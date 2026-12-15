"""Eligibility labels and the missing-document check.

Plain rules over explicit requirements. A label is only ever "met" or "not met" when the
profile holds the figure to compare; otherwise it is "needs verification". Nothing is guessed,
and there is no score.
"""

import re
from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import Decimal

from ..pipeline.areas import LABELS
from ..schemas_planner import AdmissionCheck, Check, Eligibility
from ..schemas_profile import Profile

# A source checked longer ago than this needs another look.
STALE_AFTER = timedelta(days=180)

# What a "document" requirement can point at. "transcripts" means every semester marksheet.
DOCUMENT_SLOTS = {
    "school10": "10th marksheet",
    "school12": "12th marksheet",
    "transcripts": "Semester marksheets",
    "syllabus": "Syllabus",
    "aps": "APS certificate",
    "sop": "Statement of purpose",
    "lor": "Recommendation letters",
    "passport": "Passport",
}


@dataclass
class AreaFact:
    """What keyword rules found for one subject area. A suggestion, not a verdict."""

    label: str
    # Courses found, like "MA102 Engineering Mathematics II (4 credits, syllabus)".
    courses: list[str] = field(default_factory=list)
    credits: Decimal = Decimal(0)
    credits_missing: int = 0


@dataclass
class Facts:
    cgpa: Decimal | None = None
    # name (lower case) -> (score text, expired, expiry date)
    tests: dict[str, tuple[str | None, bool, date | None]] = field(default_factory=dict)
    uploaded: set[str] = field(default_factory=set)
    semester_slots: list[str] = field(default_factory=list)
    unreadable: set[str] = field(default_factory=set)
    areas: dict[str, AreaFact] = field(default_factory=dict)
    has_courses: bool = False
    # Test name (lower case) -> date taken, and its section scores by lower-case section name.
    test_dates: dict[str, date | None] = field(default_factory=dict)
    test_sections: dict[str, dict[str, str | None]] = field(default_factory=dict)
    # The highest grade point on the user's own grading scale; the top of the CGPA.
    cgpa_top: Decimal | None = None
    aps_received: bool = False


def facts_from_profile(profile: Profile) -> Facts:
    facts = Facts(cgpa=profile.cgpa.value)
    facts.has_courses = any(s.courses for s in profile.semesters)
    # The attempt marked "use this score" wins; otherwise the latest one.
    ranked = sorted(profile.tests, key=lambda t: (t.use_score, t.test_date or date.min))
    for test in ranked:
        name = test.name.strip().lower()
        facts.tests[name] = (test.score, test.expired, test.expiry_date)
        facts.test_dates[name] = test.test_date
        facts.test_sections[name] = {s.name.strip().lower(): s.score for s in test.sections}
    facts.uploaded = {u.slot for u in profile.uploads if u.uploaded}
    facts.cgpa_top = max((g.points for g in profile.grading_scale), default=None)
    facts.aps_received = profile.aps.status == "received" or "aps" in facts.uploaded
    facts.semester_slots = [u.slot for u in profile.uploads if u.slot.startswith("semester:")]
    facts.unreadable = {
        d.slot for d in profile.documents if not d.superseded and d.extraction == "failed"
    }
    return facts


def _number(text: str | None) -> Decimal | None:
    match = re.search(r"\d+(?:\.\d+)?", text or "")
    return Decimal(match.group()) if match else None


def evaluate(requirement: dict, facts: Facts, today: date, recheck: bool) -> tuple[str, str]:
    """The label and a plain sentence explaining it."""
    verdict, message = _compare(requirement, facts, today)
    if verdict == "met":
        verified = requirement["verified_on"]
        if recheck:
            return "verify", "Flagged for a recheck. Confirm the requirement on the official page."
        if verified is None or today - verified > STALE_AFTER:
            return "verify", "The source was last checked more than six months ago, or never."
    return verdict, message


def _compare(requirement: dict, facts: Facts, today: date | None = None) -> tuple[str, str]:
    kind = requirement["kind"]
    minimum: Decimal | None = requirement["min_value"]

    if kind == "cgpa":
        if minimum is None:
            return "unspecified", "No minimum is stated."
        if facts.cgpa is None:
            return "verify", "Your CGPA is not in your profile yet."
        if facts.cgpa >= minimum:
            return "met", f"Your CGPA is {facts.cgpa:.2f}; {minimum:.2f} is asked."
        return "not_met", f"Your CGPA is {facts.cgpa:.2f}; {minimum:.2f} is asked."

    if kind == "test":
        name = (requirement["test_name"] or "").strip().lower()
        if not name:
            return "verify", "Say which test this is."
        found = facts.tests.get(name)
        if found is None:
            return "not_met", f"No {requirement['test_name']} result in your profile."
        score, expired, expires = found
        if expired:
            when = f" on {expires:%d %b %Y}" if expires else ""
            return "verify", f"Your {requirement['test_name']} result has expired{when}."
        if minimum is None:
            return "met", f"{requirement['test_name']} taken; no minimum is stated."
        value = _number(score)
        if value is None:
            return "verify", f"Your {requirement['test_name']} score is not recorded."
        if value < minimum:
            return "not_met", f"Your score is {value:g}; {minimum:g} is asked."
        return _test_details(requirement, facts, name, value, minimum, today)

    if kind == "document":
        if requirement["waived"]:
            return "met", "Not needed for this programme (your note)."
        slot = requirement["document_slot"]
        if slot not in DOCUMENT_SLOTS:
            return "verify", "The app cannot tell whether this one is attached."
        if _attached(slot, facts):
            return "met", "Attached."
        return "not_met", "Not uploaded yet."

    if kind == "subject_area":
        return _subject_area(requirement, facts)

    return "verify", "Needs a human check."


def _test_details(
    requirement: dict, facts: Facts, name: str, value: Decimal, minimum: Decimal, today: date | None
) -> tuple[str, str]:
    """Overall score is enough; now the section minimum and the validity window."""
    label = requirement["test_name"]
    section_min: Decimal | None = requirement.get("section_min")
    if section_min is not None:
        sections = facts.test_sections.get(name) or {}
        scores = {k: _number(v) for k, v in sections.items()}
        if not sections or any(v is None for v in scores.values()):
            return "verify", f"Your {label} section scores are not all recorded; {section_min:g} is asked in each."
        low = [f"{k.title()} {v:g}" for k, v in scores.items() if v is not None and v < section_min]
        if low:
            return "not_met", f"Overall {value:g} is enough, but {', '.join(low)} is below {section_min:g}."
    months: int | None = requirement.get("validity_months")
    if months:
        taken = facts.test_dates.get(name)
        if taken is None:
            return "verify", f"Your {label} date is not recorded; it must be at most {months} months old."
        if today and taken + timedelta(days=round(months * 30.4)) < today:
            return "verify", f"Your {label} result from {taken:%d %b %Y} is older than {months} months."
    return "met", f"Your score is {value:g}; {minimum:g} is asked."


def _subject_area(requirement: dict, facts: Facts) -> tuple[str, str]:
    """Always "verify": the areas come from keywords, so they are shown as evidence to check."""
    key = requirement["subject_area"]
    label = LABELS.get(key or "")
    if label is None:
        return "verify", "Choose which subject area this is."
    if not facts.has_courses:
        return "verify", "No subjects are in your profile yet."
    found = facts.areas.get(key)
    if found is None:
        return "verify", f"No subject in your profile mentions {label.lower()}. Check by hand."
    minimum: Decimal | None = requirement["min_value"]
    seen = f"Suggested by keywords: {'; '.join(found.courses)}."
    if minimum is None:
        return "verify", f"{seen} Confirm it covers what is asked."
    unknown = f" {found.credits_missing} without credits." if found.credits_missing else ""
    return "verify", f"{seen} That is {found.credits:g} credits; {minimum:g} asked.{unknown}"


def _attached(slot: str, facts: Facts) -> bool:
    if slot == "transcripts":
        return bool(facts.semester_slots) and all(s in facts.uploaded for s in facts.semester_slots)
    return slot in facts.uploaded


def tally(verdicts: list[str]) -> Eligibility:
    return Eligibility(
        met=verdicts.count("met"),
        not_met=verdicts.count("not_met"),
        verify=verdicts.count("verify"),
        unspecified=verdicts.count("unspecified"),
        total=len(verdicts),
    )


def missing_documents(requirements: list[dict], facts: Facts) -> list[Check]:
    """Missing, expired, unreadable and incomplete items for one programme."""
    checks: list[Check] = []
    for r in requirements:
        if r["waived"]:
            continue
        rid = r["id"]
        if r["kind"] == "document" and r["document_slot"] in DOCUMENT_SLOTS:
            slot = r["document_slot"]
            label = DOCUMENT_SLOTS[slot]
            if slot == "transcripts":
                absent = [s for s in facts.semester_slots if s not in facts.uploaded]
                if not facts.semester_slots:
                    checks.append(Check(code="incomplete", message=f"{label}: no semesters entered in your profile.", requirement_id=rid))
                elif absent:
                    checks.append(Check(code="missing", message=f"{label}: {len(absent)} not uploaded.", requirement_id=rid))
                if any(s in facts.unreadable for s in facts.semester_slots):
                    checks.append(Check(code="unreadable", message=f"{label}: a file could not be read.", requirement_id=rid))
            elif slot not in facts.uploaded:
                checks.append(Check(code="missing", message=f"{label} is not uploaded.", requirement_id=rid))
            elif slot in facts.unreadable:
                checks.append(Check(code="unreadable", message=f"{label} could not be read.", requirement_id=rid))
        elif r["kind"] == "test":
            name = (r["test_name"] or "").strip().lower()
            found = facts.tests.get(name)
            if found is None:
                checks.append(Check(code="missing", message=f"{r['test_name'] or 'Test'} result is not in your profile.", requirement_id=rid))
            elif found[1]:
                checks.append(Check(code="expired", message=f"{r['test_name']} result has expired.", requirement_id=rid))
            elif found[0] is None:
                checks.append(Check(code="incomplete", message=f"{r['test_name']} has no score recorded.", requirement_id=rid))
    return checks


# Admission policy of the programme itself ---------------------------------------------------

_SCALE_NAMES = {"4": "4.0 scale", "10": "10-point scale", "100": "percentage", "de": "German scale"}


def german_grade(yours: Decimal, best: Decimal, passing: Decimal) -> Decimal | None:
    """The modified Bavarian formula: 1 + 3 * (best - yours) / (best - lowest passing)."""
    if best <= passing or yours > best or yours < 0:
        return None
    grade = 1 + 3 * (best - yours) / (best - passing)
    return max(Decimal(1), min(Decimal(5), grade)).quantize(Decimal("0.01"))


def converted_grade(p: dict, facts: Facts) -> tuple[Decimal | None, str]:
    """The user's CGPA on the programme's scale, and the words saying how it was made."""
    scale = p.get("gpa_scale")
    if facts.cgpa is None:
        return None, "Your CGPA is not in your profile yet."
    if facts.cgpa_top is None or facts.cgpa_top <= 0:
        return None, "Your grading scale is not in your profile, so the CGPA cannot be converted."
    if scale == "de":
        passing = p.get("pass_grade")
        if passing is None:
            return None, "Enter the lowest passing grade of your grading scale to convert to the German grade."
        grade = german_grade(facts.cgpa, facts.cgpa_top, passing)
        if grade is None:
            return None, "The CGPA does not fit between your lowest passing grade and the top of your scale."
        return grade, (
            f"Modified Bavarian formula: best {facts.cgpa_top:g}, lowest pass {passing:g}, yours {facts.cgpa:g}."
        )
    top = Decimal(scale) if scale else None
    if top is None:
        return None, ""
    return (facts.cgpa / facts.cgpa_top * top).quantize(Decimal("0.01")), (
        f"{facts.cgpa:g} of {facts.cgpa_top:g}, scaled in proportion to {top:g}."
    )


def admission_checks(p: dict, facts: Facts) -> list[AdmissionCheck]:
    """Checks that come from the programme's own policy fields rather than from a requirement."""
    out: list[AdmissionCheck] = []
    minimum, scale = p.get("min_gpa"), p.get("gpa_scale")
    if minimum is not None and scale:
        grade, how = converted_grade(p, facts)
        label = f"Minimum grade {minimum:g} ({_SCALE_NAMES[scale]})"
        if grade is None:
            out.append(AdmissionCheck(key="gpa", label=label, verdict="verify", message=how))
        else:
            better = grade <= minimum if scale == "de" else grade >= minimum
            tail = "lower is better" if scale == "de" else "higher is better"
            out.append(AdmissionCheck(
                key="gpa", label=label, verdict="met" if better else "not_met",
                message=f"Your grade there is {grade:g}; {minimum:g} is asked ({tail}). {how}",
            ))
    for key, name, policy in (("gre", "GRE", p.get("gre_policy")), ("gmat", "GMAT", p.get("gmat_policy"))):
        if policy == "required":
            have = key in facts.tests
            out.append(AdmissionCheck(
                key=key, label=f"{name} required",
                verdict="met" if have else "not_met",
                message=f"{name} result is in your profile." if have else f"No {name} result in your profile.",
            ))
    if p.get("aps_required"):
        out.append(AdmissionCheck(
            key="aps", label="APS certificate required",
            verdict="met" if facts.aps_received else "not_met",
            message="Your APS certificate is received." if facts.aps_received else "Your APS certificate is not received yet.",
        ))
    return out
