"""What the profile already gives a programme and what it still needs, worked out live.

Nothing here is typed by the owner: it is the requirements, the admission rules and the checklist
judged against the profile, plus a few warnings (intake, field, passport).
"""

from datetime import date
from uuid import UUID

from .. import countries
from ..schemas_planner import AdmissionCheck, FitLine, ProfileFit, Warn
from . import eligibility
from .eligibility import Facts
from .finance import add_months

# Where the profile holds each kind of file or fact.
SLOT_PATH = {
    "school10": "/profile/school10", "school12": "/profile/school12", "transcripts": "/profile/bachelor",
    "syllabus": "/profile/syllabus", "aps": "/profile/aps", "sop": "/profile/sop", "lor": "/profile/lor",
    "passport": "/profile/personal",
}
ADMISSION_PATH = {
    "gpa": "/profile/bachelor", "gre": "/profile/tests", "gmat": "/profile/tests",
    "aps": "/profile/aps", "work": "/profile/experience",
}
REQUIREMENT_PATH = {"cgpa": "/profile/bachelor", "test": "/profile/tests", "subject_area": "/profile/syllabus"}


def evaluate(
    r: dict, requirements: list[dict], items: list[dict], facts: Facts, today: date
) -> tuple[list[tuple[FitLine, str]], list[AdmissionCheck]]:
    """Every line as (line, verdict), and the admission checks that were part of it."""
    deadline = r.get("test_score_deadline") or r.get("deadline")
    lines: list[tuple[FitLine, str]] = []
    for q in requirements:
        verdict, message = eligibility.evaluate(q, facts, today, r["recheck"], deadline)
        lines.append((FitLine(
            key=f"req:{q['id']}", label=q["label"], message=message,
            to=REQUIREMENT_PATH.get(q["kind"]), tab="admission",
        ), verdict))
    checks = eligibility.admission_checks(r, facts, items)
    for c in checks:
        slot = next((i.get("profile_slot") for i in items if f"doc:{i['kind']}" == c.key), None)
        lines.append((FitLine(
            key=f"adm:{c.key}", label=c.label, message=c.message,
            to=SLOT_PATH.get(slot) if c.key.startswith("doc:") else ADMISSION_PATH.get(c.key),
            tab="apply" if c.key.startswith("doc:") else "admission",
        ), c.verdict))
    return lines, checks


def profile_fit(lines: list[tuple[FitLine, str]]) -> ProfileFit:
    return ProfileFit(
        have=[line for line, verdict in lines if verdict == "met"],
        need=[line for line, verdict in lines if verdict in ("not_met", "verify")],
    )


def intake_start(r: dict, facts: Facts) -> date | None:
    """The first day of the programme's term, or of the chosen intake when it has none."""
    term, year = r.get("intake_term"), r.get("intake_year")
    if not (term and year) and facts.target_intake:
        term, year = facts.target_intake
    return date(year, countries.INTAKE_MONTH[term], 1) if term and year else None


def _words(text: str | None) -> list[str]:
    return [w for w in (text or "").lower().replace(",", " ").replace("/", " ").split() if len(w) >= 4]


def field_match(r: dict, facts: Facts) -> bool | None:
    wanted = _words(facts.study_field)
    if not wanted:
        return None
    haystack = " ".join(filter(None, [r.get("discipline"), r.get("specialization"), r.get("name"), r.get("department")])).lower()
    if not haystack:
        return None
    return any(w in haystack for w in wanted)


def warnings(r: dict, facts: Facts) -> tuple[list[Warn], bool | None]:
    out: list[Warn] = []
    match: bool | None = None
    term, year = r.get("intake_term"), r.get("intake_year")
    if term and year and facts.target_intake:
        match = (term, year) == tuple(facts.target_intake)
        if not match:
            want = f"{facts.target_intake[0].title()} {facts.target_intake[1]}"
            out.append(Warn(
                key="intake", tab="overview",
                message=f"It starts {term.title()} {year}; your chosen intake is {want}.",
            ))
    start = intake_start(r, facts)
    if facts.passport_expiry and start:
        needed = add_months(start, countries.PASSPORT_WARNING_MONTHS)
        if facts.passport_expiry < needed:
            out.append(Warn(
                key="passport", tab="overview",
                message=(
                    f"Your passport expires {facts.passport_expiry:%d %b %Y}. It should be valid until at "
                    f"least {needed:%d %b %Y}, {countries.PASSPORT_WARNING_MONTHS} months after you start."
                ),
            ))
    if r.get("min_gpa") is not None and facts.cgpa_flags:
        out.append(Warn(key="cgpa", tab="admission", message="Your CGPA is flagged in the profile: " + " ".join(facts.cgpa_flags)))
    return out, match


def gaps(rows: list[tuple[UUID, str, ProfileFit]]) -> list[tuple[str, str, str | None, list[str]]]:
    """Missing things that hold back more than one programme, most common first."""
    found: dict[str, tuple[str, str | None, list[str]]] = {}
    for _, name, fit in rows:
        for line in fit.need:
            # One line per kind of thing, not per requirement id.
            key = line.key.split(":", 1)[1] if line.key.startswith("adm:") else line.label.lower()
            label, to, names = found.setdefault(key, (line.label, line.to, []))
            if name not in names:
                names.append(name)
    ordered = sorted(found.items(), key=lambda kv: -len(kv[1][2]))
    return [(k, label, to, names) for k, (label, to, names) in ordered if len(names) > 1]

