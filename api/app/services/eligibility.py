"""Eligibility labels and the missing-document check.

Plain rules over explicit requirements. A label is only ever "met" or "not met" when the
profile holds the figure to compare; otherwise it is "needs verification". Nothing is guessed,
and there is no score.
"""

import re
from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import Decimal

from .. import clock, countries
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
    "language_tests": "English test scores",
}
LANGUAGE_FAMILIES = ("ielts", "toefl", "pte", "duolingo", "testdaf", "telc")


@dataclass
class AreaFact:
    """What keyword rules found for one subject area. A suggestion, not a verdict."""

    label: str
    # Courses found, like "MA102 Engineering Mathematics II (4 credits, syllabus)".
    courses: list[str] = field(default_factory=list)
    credits: Decimal = Decimal(0)
    credits_missing: int = 0
    # From the topics the user confirmed, which unlike keywords can decide a requirement.
    confirmed: list[str] = field(default_factory=list)
    confirmed_credits: Decimal = Decimal(0)
    unconfirmed: int = 0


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
    # Every attempt of a test family: (score text, test date, expiry date), best choice last.
    attempts: dict[str, list[tuple[str | None, date | None, date | None]]] = field(default_factory=dict)
    country: str = "us"
    target_intake: tuple[str, int] | None = None
    study_field: str | None = None
    # Months of work in the profile (jobs and internships, overlaps counted once).
    experience_months: int = 0
    passport_expiry: date | None = None
    # Where the CGPA comes from, and what the profile says is wrong with it.
    cgpa_source: str = "computed"
    cgpa_flags: list[str] = field(default_factory=list)


def experience_months(profile: Profile, today: date) -> int:
    """Months of work, with overlapping jobs counted once. Projects do not count."""
    spans = sorted(
        (e.start_date, e.end_date or today)
        for e in profile.experiences
        if e.kind == "experience" and e.start_date and (e.end_date or today) >= e.start_date
    )
    total_days, current_end = 0, None
    for start, end in spans:
        if current_end is None or start > current_end:
            total_days += (end - start).days
            current_end = end
        elif end > current_end:
            total_days += (end - current_end).days
            current_end = end
    return int(total_days / 30.4)


def facts_from_profile(profile: Profile, preferences=None, today: date | None = None) -> Facts:
    today = today or clock.today()
    bachelor = next((e for e in profile.educations if e.level == "bachelor"), None)
    facts = Facts(cgpa=profile.cgpa.value)
    if facts.cgpa is None and bachelor and bachelor.printed_cgpa is not None:
        facts.cgpa, facts.cgpa_source = bachelor.printed_cgpa, "printed"
    facts.cgpa_flags = [f.message for f in profile.cgpa.flags]
    facts.passport_expiry = profile.personal.passport_expiry_date
    facts.experience_months = experience_months(profile, today)
    if preferences is not None:
        facts.country = preferences.country
        facts.study_field = preferences.study_field
        intake = preferences.intake.get(preferences.country)
        facts.target_intake = (intake.term, intake.year) if intake else None
    facts.has_courses = any(s.courses for s in profile.semesters)
    # The attempt marked "use this score" wins; otherwise the latest one.
    ranked = sorted(profile.tests, key=lambda t: (t.use_score, t.test_date or date.min))
    for test in ranked:
        name = test.name.strip().lower()
        family = countries.test_family(test.name)
        sections = {s.name.strip().lower(): s.score for s in test.sections}
        for key in {name, family}:
            facts.tests[key] = (test.score, test.expired, test.expiry_date)
            facts.test_dates[key] = test.test_date
            facts.test_sections[key] = sections
        facts.attempts.setdefault(family, []).append((test.score, test.test_date, test.expiry_date))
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


def _find_test(name: str, facts: Facts) -> tuple[tuple[str | None, bool, date | None] | None, str]:
    """The result held for a test name, trying the exact name and then its family."""
    plain = name.strip().lower()
    key = plain if plain in facts.tests else countries.test_family(name)
    return facts.tests.get(key), key


def evaluate(
    requirement: dict, facts: Facts, today: date, recheck: bool, deadline: date | None = None
) -> tuple[str, str]:
    """The label and a plain sentence explaining it."""
    verdict, message = _compare(requirement, facts, today, deadline)
    if verdict == "met":
        verified = requirement["verified_on"]
        if recheck:
            return "verify", "Flagged for a recheck. Confirm the requirement on the official page."
        if verified is None or today - verified > STALE_AFTER:
            return "verify", "The source was last checked more than six months ago, or never."
    return verdict, message


def _compare(
    requirement: dict, facts: Facts, today: date | None = None, deadline: date | None = None
) -> tuple[str, str]:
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
        found, key = _find_test(name, facts)
        if found is None:
            return "not_met", f"No {requirement['test_name']} result in your profile."
        score, expired, expires = found
        if expired:
            when = f" on {expires:%d %b %Y}" if expires else ""
            return "verify", f"Your {requirement['test_name']} result has expired{when}."
        asked_in_parts = requirement.get("section_mins") or requirement.get("section_min") is not None
        if minimum is None and not asked_in_parts:
            return "met", f"{requirement['test_name']} taken; no minimum is stated."
        value = _number(score)
        if value is None and minimum is not None:
            return "verify", f"Your {requirement['test_name']} score is not recorded."
        if minimum is not None and name.startswith("toefl") and (value <= 6) != (minimum <= 6):
            return "verify", (
                f"Your score is {value:g} and {minimum:g} is asked: one is on TOEFL's 1-6 scale, "
                "the other on 0-120. Check the official concordance."
            )
        if minimum is not None and value < minimum:
            return "not_met", f"Your score is {value:g}; {minimum:g} is asked.{_other_attempt(facts, name, value, minimum)}"
        verdict, message = _test_details(requirement, facts, key, value, minimum, today)
        if verdict == "met" and expires and deadline and expires < deadline:
            return "verify", (
                f"Your {requirement['test_name']} result expires on {expires:%d %b %Y}, "
                f"before the {deadline:%d %b %Y} deadline."
            )
        return verdict, message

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

    if requirement.get("confirmed_on"):
        return "met", f"You checked this on {requirement['confirmed_on']:%d %b %Y}."
    return "verify", "Needs a human check."


def _other_attempt(facts: Facts, name: str, used: Decimal, minimum: Decimal) -> str:
    """Says so when another attempt of the same test would meet the minimum. Information only."""
    for score, taken, _ in facts.attempts.get(countries.test_family(name), []):
        value = _number(score)
        if value is not None and value >= minimum and value != used:
            when = f" from {taken:%d %b %Y}" if taken else ""
            return f" Another attempt{when} scored {value:g}, which would meet it. Mark it as the score to use."
    return ""


def _test_details(
    requirement: dict, facts: Facts, name: str, value: Decimal, minimum: Decimal, today: date | None
) -> tuple[str, str]:
    """Overall score is enough; now the section minimums and the validity window."""
    label = requirement["test_name"]
    overall = f"Overall {value:g} is enough, but " if minimum is not None else ""
    asked: dict = requirement.get("section_mins") or {}
    if asked:
        sections = facts.test_sections.get(name) or {}
        scores = {part: _number(sections.get(part.lower())) for part in asked}
        low = [f"{part} {v:g} is below {asked[part]:g}" for part, v in scores.items() if v is not None and v < asked[part]]
        if low:
            return "not_met", f"{overall}{', '.join(low)}."
        absent = [part for part, v in scores.items() if v is None]
        if absent:
            return "verify", f"Your {label} {', '.join(absent)} score is not recorded."
    section_min: Decimal | None = requirement.get("section_min")
    if section_min is not None:
        sections = facts.test_sections.get(name) or {}
        scores = {k: _number(v) for k, v in sections.items()}
        if not sections or any(v is None for v in scores.values()):
            return "verify", f"Your {label} section scores are not all recorded; {section_min:g} is asked in each."
        low = [f"{k.title()} {v:g}" for k, v in scores.items() if v is not None and v < section_min]
        if low:
            return "not_met", f"{overall}{', '.join(low)} is below {section_min:g}."
    months: int | None = requirement.get("validity_months")
    if months:
        taken = facts.test_dates.get(name)
        if taken is None:
            return "verify", f"Your {label} date is not recorded; it must be at most {months} months old."
        if today and taken + timedelta(days=round(months * 30.4)) < today:
            return "verify", f"Your {label} result from {taken:%d %b %Y} is older than {months} months."
    if minimum is None:
        return "met", f"Every part of your {label} meets what is asked."
    return "met", f"Your score is {value:g}; {minimum:g} is asked."


def _subject_area(requirement: dict, facts: Facts) -> tuple[str, str]:
    """Decided only by topics the user confirmed. Keywords alone are shown as evidence to check."""
    key = requirement["subject_area"]
    label = LABELS.get(key or "")
    if label is None:
        return "verify", "Choose which subject area this is."
    if not facts.has_courses:
        return "verify", "No subjects are in your profile yet."
    found = facts.areas.get(key)
    minimum: Decimal | None = requirement["min_value"]
    if found is not None and found.confirmed:
        seen = f"From your confirmed topics: {'; '.join(found.confirmed)}."
        if minimum is None:
            return "met", seen
        total = f"That is {found.confirmed_credits:g} credits; {minimum:g} asked."
        if found.confirmed_credits >= minimum:
            return "met", f"{seen} {total}"
        if not found.unconfirmed:
            return "not_met", f"{seen} {total}"
    if found is None:
        return "verify", f"No subject in your profile mentions {label.lower()}. Check by hand."
    seen = f"Suggested by keywords: {'; '.join(found.courses)}."
    if minimum is None:
        return "verify", f"{seen} Confirm it covers what is asked."
    unknown = f" {found.credits_missing} without credits." if found.credits_missing else ""
    return "verify", f"{seen} That is {found.credits:g} credits; {minimum:g} asked.{unknown}"


def has_slot(slot: str, facts: Facts) -> bool:
    return _attached(slot, facts)


def _attached(slot: str, facts: Facts) -> bool:
    if slot == "language_tests":
        return any(f in facts.tests for f in LANGUAGE_FAMILIES)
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
            found, _ = _find_test((r["test_name"] or ""), facts)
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
    grade, how = _converted_grade(p, facts)
    if grade is not None:
        how += f" Used the {facts.cgpa_source} CGPA."
        if facts.cgpa_flags:
            how += " Your profile flags a problem with it: " + " ".join(facts.cgpa_flags)
    return grade, how


def _converted_grade(p: dict, facts: Facts) -> tuple[Decimal | None, str]:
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
    return (facts.cgpa / facts.cgpa_top * top).quantize(Decimal("0.001")), (
        f"{facts.cgpa:g} of {facts.cgpa_top:g}, scaled in proportion to {top:g}."
    )


def admission_checks(
    p: dict, facts: Facts, items: list[dict] | None = None, requirements: list[dict] | None = None
) -> list[AdmissionCheck]:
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
        # A requirement for the same test already says it, with the minimum.
        listed = any(
            r["kind"] == "test" and (r["test_name"] or "").strip().lower().startswith(key)
            for r in requirements or []
        )
        if policy == "required" and not listed:
            have = key in facts.tests
            out.append(AdmissionCheck(
                key=key, label=f"{name} required",
                verdict="met" if have else "not_met",
                message=f"{name} result is in your profile." if have else f"No {name} result in your profile.",
            ))
    # The checklist item for the APS certificate covers the same question, so it is not asked twice.
    on_list = any(i["kind"] == "aps" and i["required"] for i in items or [])
    if p.get("aps_required") and not on_list and facts.country == "de":
        out.append(AdmissionCheck(
            key="aps", label="APS certificate required",
            verdict="met" if facts.aps_received else "not_met",
            message="Your APS certificate is received." if facts.aps_received else "Your APS certificate is not received yet.",
        ))
    wanted = p.get("work_experience_months")
    if wanted:
        have = facts.experience_months
        out.append(AdmissionCheck(
            key="work", label=f"Work experience of {wanted} months",
            verdict="met" if have >= wanted else "not_met",
            message=f"Your profile has {have} months of jobs and internships (overlaps counted once); {wanted} are asked.",
        ))
    out.extend(checklist_checks(items or [], facts))
    return out


def checklist_checks(items: list[dict], facts: Facts) -> list[AdmissionCheck]:
    """The documents the application lists, judged by what the profile already holds."""
    out = []
    for item in items:
        slot = item.get("profile_slot")
        if not item["required"] or slot not in DOCUMENT_SLOTS:
            continue
        label = DOCUMENT_SLOTS[slot]
        have = _attached(slot, facts)
        out.append(AdmissionCheck(
            key=f"doc:{item['kind']}", label=item["label"] or label,
            verdict="met" if have else "not_met",
            message="Uploaded in your profile." if have else "Not uploaded in your profile yet.",
        ))
    return out


def checklist_missing(items: list[dict], facts: Facts) -> list[Check]:
    """Missing and unreadable files for the documents the application lists."""
    checks: list[Check] = []
    for item in items:
        slot = item.get("profile_slot")
        # An item you marked final or sent is done, whatever the profile holds.
        if not item["required"] or slot not in DOCUMENT_SLOTS or item.get("status") in ("final", "submitted"):
            continue
        label = item["label"] or DOCUMENT_SLOTS[slot]
        if slot == "transcripts":
            absent = [x for x in facts.semester_slots if x not in facts.uploaded]
            if not facts.semester_slots:
                checks.append(Check(code="incomplete", message=f"{label}: no semesters entered in your profile."))
            elif absent:
                checks.append(Check(code="missing", message=f"{label}: {len(absent)} not uploaded."))
            if any(x in facts.unreadable for x in facts.semester_slots):
                checks.append(Check(code="unreadable", message=f"{label}: a file could not be read."))
        elif not _attached(slot, facts):
            word = "has no result in your profile" if slot == "language_tests" else "is not uploaded"
            checks.append(Check(code="missing", message=f"{label} {word}."))
        elif slot in facts.unreadable:
            checks.append(Check(code="unreadable", message=f"{label} could not be read."))
    return checks
