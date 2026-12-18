"""Reads what the credit matching needs, stores what the user enters and runs the rules."""

import re
from datetime import date
from decimal import ROUND_DOWN, Decimal
from uuid import UUID

from psycopg.types.json import Jsonb

from .. import countries
from ..db import Conn
from ..errors import api_error
from ..pipeline import areas as area_rules
from ..pipeline import overlap as overlap_rules
from ..pipeline import topics as topic_rules
from ..pipeline import units as unit_rules
from ..schemas_credits import (
    CourseCredit, CourseFactIn, CourseUnit, CreditMatch, CreditOverview, CreditRules, CreditSettings, CreditSummary, Formula, Repeat,
    TopicChoice, TopicShare,
)
from . import curricular, syllabus
from .eligibility import AreaFact, Facts

_SETTINGS = tuple(CreditSettings.model_fields)
_CHOICES = [TopicChoice(key=key, label=label) for key, label, _ in topic_rules.TOPICS]


def settings(conn: Conn, user_id: UUID) -> CreditSettings:
    row = conn.execute("select * from app.credit_setting where user_id = %s", [user_id]).fetchone()
    return CreditSettings(**{f: row[f] for f in _SETTINGS}) if row else CreditSettings()


def degree_ects(conn: Conn, user_id: UUID, s: CreditSettings) -> tuple[int, str]:
    """The ECTS the whole degree counts as: the user's figure, or else 30 for each semester of it."""
    if s.target_ects:
        return s.target_ects, "your own figure"
    row = conn.execute(
        "select start_year, end_year, total_semesters from app.education_record "
        "where user_id = %s and level = 'bachelor'",
        [user_id],
    ).fetchone()
    if row:
        years = (row["end_year"] or 0) - (row["start_year"] or 0)
        for semesters, source in ((row["total_semesters"], "semesters"), (years * 2, "years")):
            if semesters and 60 <= semesters * 30 <= 360:
                count = f"{semesters} semesters" if source == "semesters" else f"{years} years"
                return semesters * 30, f"the {count} of your degree"
    return 240, "a 4-year degree, assumed: add your degree's semesters to your profile"


def _upsert(conn: Conn, table: str, key: str, keys: dict, values: dict) -> None:
    # Table and column names come from this module and the models' own fields, never from input.
    row = {**keys, **values}
    conn.execute(
        f"insert into app.{table} ({', '.join(row)}) values ({', '.join(['%s'] * len(row))}) "
        f"on conflict ({key}) do update set {', '.join(f'{c} = excluded.{c}' for c in values)}",
        list(row.values()),
    )


def save_settings(conn: Conn, user_id: UUID, data: CreditSettings) -> None:
    _upsert(conn, "credit_setting", "user_id", {"user_id": user_id}, data.model_dump())


def save_course(conn: Conn, user_id: UUID, course_id: UUID, data: CourseFactIn) -> None:
    if not conn.execute(
        "select 1 from app.academic_course where id = %s and user_id = %s", [course_id, user_id]
    ).fetchone():
        raise api_error(404, "course_not_found", "That subject no longer exists.")
    values = {f: getattr(data, f) for f in data.model_fields_set}
    if values.get("units") is not None:
        if any(t not in topic_rules.LABELS for u in data.units for t in u.topics):
            raise api_error(422, "bad_topic", "Choose one of the listed topics.")
        values["units"] = Jsonb([u.model_dump(mode="json") for u in data.units])
        if "topics" not in values:
            data = data.model_copy(update={"topics": _from_units(data.units)})
            values["topics"] = data.topics
    if values.get("topics") is not None:
        if any(t.topic not in topic_rules.LABELS for t in data.topics):
            raise api_error(422, "bad_topic", "Choose one of the listed topics.")
        values["topics"] = Jsonb([{"topic": t.topic, "share": str(t.share)} for t in data.topics])
    if values:
        _upsert(conn, "course_fact", "course_id", {"course_id": course_id, "user_id": user_id}, values)


def _from_units(units: list[CourseUnit]) -> list[TopicShare]:
    """Each topic's share of the hours. A unit with two topics gives each half."""
    total = sum((u.hours for u in units), Decimal(0))
    weights: dict[str, Decimal] = {}
    for unit in units:
        for key in unit.topics:
            weights[key] = weights.get(key, Decimal(0)) + unit.hours / len(unit.topics)
    shares = ((k, (v / total).quantize(Decimal("0.0001"), rounding=ROUND_DOWN)) for k, v in weights.items())
    return [TopicShare(topic=k, share=v) for k, v in shares if v > 0]


# "Teaching Scheme (Hrs./Week) 03 -- 01 04": the last figure is the total.
_WEEKLY = re.compile(r"Hrs\.?\s*/\s*Week\)?\s*(?:(?:\d{1,2}|--|-)\s+){2,3}(\d{1,2})\b", re.I)


def _weekly_hours(body: str) -> Decimal | None:
    found = _WEEKLY.search(body)
    return Decimal(int(found[1])) if found and 0 < int(found[1]) <= 40 else None


def _repeats(rows: list[dict]) -> None:
    """Fill in how much of each course an earlier one already taught. Labs pair with theory, so they are left out."""
    seen: list[tuple[str, str | None, list]] = []
    for row in rows:
        found = overlap_rules.lines(row["body"]) if row["kind"] in ("theory", "project") else []
        row["repeats"] = None
        if found:
            same: set[int] = set()
            best, best_count = None, 0
            for label, code, earlier in seen:
                if code and code == row["code"]:
                    continue
                hits = overlap_rules.repeated(found, earlier)
                same |= hits
                if len(hits) > best_count:
                    best, best_count = label, len(hits)
            percent = (Decimal(len(same)) * 100 / len(found)).quantize(Decimal(1))
            if percent >= curricular.MIN_REPEAT:
                row["repeats"] = Repeat(percent=percent, of=best)
            seen.append((" ".join(x for x in (row["code"], row["name"]) if x), row["code"], found))
        if row["repeat_percent"] is not None:
            row["repeats"] = (
                Repeat(percent=row["repeat_percent"], of=row["repeats"].of if row["repeats"] else None)
                if row["repeat_percent"] > 0 else None
            )


def confirm_suggested(conn: Conn, user_id: UUID) -> None:
    """Accept the suggestion for every course the user has not decided on. Courses without one stay open."""
    for c in _courses(conn, user_id):
        if c["topics"] is None and c["suggested"]:
            save_course(conn, user_id, c["course_id"], CourseFactIn(topics=c["suggested"]))


def _courses(conn: Conn, user_id: UUID) -> list[dict]:
    rows = conn.execute(
        "select c.id, s.number as semester, c.code, c.name, c.credits, c.grade, c.marks, c.grade_points, "
        "f.kind, f.status, f.weekly_hours, f.ects_override, f.topics, f.level, f.repeat_percent, f.units "
        "from app.academic_course c join app.semester s on s.id = c.semester_id and s.user_id = c.user_id "
        "left join app.course_fact f on f.course_id = c.id and f.user_id = c.user_id "
        "where c.user_id = %s order by s.number, c.position",
        [user_id],
    ).fetchall()
    texts = {t.course_id: t.syllabus for t in syllabus.course_texts(conn, user_id)}
    out = []
    for r in rows:
        body = texts.get(str(r["id"]), "")
        found, basis = topic_rules.suggest(r["name"], body)
        if r["units"] is not None:
            units = [CourseUnit(**u) for u in r["units"]]
        else:
            units = [
                CourseUnit(title=u.text.split("\n", 1)[0][:2000], hours=Decimal(u.hours),
                           topics=topic_rules.unit_topics(u.text))
                for u in unit_rules.read(body)
            ]
        out.append({
            "body": body, "grade": r["grade"], "grade_points": r["grade_points"],
            "level": r["level"] or curricular.level_of(r["name"]), "repeat_percent": r["repeat_percent"],
            "units": units,
            "course_id": r["id"], "semester": r["semester"], "code": r["code"], "name": r["name"],
            "credits": r["credits"],
            "kind": r["kind"] or curricular.kind_of(r["name"]),
            "status": r["status"] or curricular.status_of(r["grade"], r["marks"], r["grade_points"]),
            "weekly_hours": r["weekly_hours"] if r["weekly_hours"] is not None else _weekly_hours(body),
            "ects_override": r["ects_override"],
            "topics": None if r["topics"] is None else [TopicShare(**t) for t in r["topics"]],
            "suggested": [TopicShare(topic=k, share=v) for k, v in found],
            "suggested_from": basis, "has_syllabus": bool(body),
        })
    _repeats(out)
    return out


def _engine_course(c: dict) -> curricular.Course:
    return curricular.Course(
        id=str(c["course_id"]),
        label=" ".join(x for x in (c["code"], c["name"]) if x) or "Unnamed subject",
        credits=c["credits"], kind=c["kind"], status=c["status"], weekly_hours=c["weekly_hours"],
        ects_override=c["ects_override"],
        topics=None if c["topics"] is None else [(t.topic, t.share) for t in c["topics"]],
        code=c["code"], name=c["name"], semester=c["semester"], grade=c["grade"], grade_points=c["grade_points"],
        text="\n".join([c["name"] or "", c["body"], *(u.title for u in c["units"])]),
        keywords="; ".join([u.title for u in c["units"]][:10] or [topic_rules.LABELS[t.topic] for t in c["topics"] or []]),
        level=c["level"],
    )


def _conversion(s: CreditSettings, courses: list, degree: int) -> tuple[str, Formula | None]:
    """How home credits become ECTS under the user's settings: a sentence and the same as a fraction."""
    if note := curricular.missing_setting(s, s.method):
        return note, None
    short = lambda v: f"{curricular.round2(Decimal(v)):f}".rstrip("0").rstrip(".")  # noqa: E731
    if s.method == "contact_hours":
        each = s.weeks * s.multiplier / s.hours_per_ects
        sum_ = Formula(label="1 weekly hour", top=f"{s.weeks} weeks × {short(s.multiplier)}",
                       bottom=f"{short(s.hours_per_ects)} hours", result=f"{short(each)} ECTS")
    elif s.method == "course_count":
        sum_ = Formula(label="Each course", top=f"{degree} ECTS", bottom=f"{s.total_courses} courses",
                       result=f"{short(Decimal(degree) / s.total_courses)} ECTS")
    else:
        base = s.total_credits
        if s.honours == "earned":
            base = max(base, sum((c.credits for c in courses if c.credits and c.status != "failed"), Decimal(0)))
        sum_ = Formula(label="1 of your credits", top=f"{degree} ECTS", bottom=f"{short(base)} credits",
                       result=f"{short(Decimal(degree) / base)} ECTS")
    return f"{sum_.label} = {sum_.result}.", sum_


def overview(conn: Conn, user_id: UUID) -> CreditOverview:
    s = settings(conn, user_id)
    rows = _courses(conn, user_id)
    courses = [_engine_course(c) for c in rows]
    degree, degree_from = degree_ects(conn, user_id, s)
    conversion, formula = _conversion(s, courses, degree)
    totals = {"completed": Decimal(0), "in_progress": Decimal(0), "failed": Decimal(0)}
    out = []
    for row, course in zip(rows, courses):
        ects = curricular.ects_of(course, courses, s, s.method, degree, s.hours_per_ects)
        totals[course.status] += ects or 0
        shown = {k: v for k, v in row.items() if k in CourseCredit.model_fields}
        out.append(CourseCredit(**shown, ects=None if ects is None else curricular.round2(ects)))
    notes = []
    if note := curricular.missing_setting(s, s.method):
        notes.append(note)
    if s.method == "contact_hours" and any(c.weekly_hours is None for c in courses):
        notes.append("Enter the weekly hours of each course.")
    return CreditOverview(
        settings=s, degree_ects=degree, degree_ects_from=degree_from,
        conversion=conversion, formula=formula,
        topics=_CHOICES, courses=out, completed_ects=curricular.round2(totals["completed"]),
        in_progress_ects=curricular.round2(totals["in_progress"]), notes=notes,
    )


# The older programme requirement names a broad area; these are its topics.
_AREA_TOPICS = {
    "mathematics": ("linear_algebra", "calculus", "discrete_mathematics", "numerical_methods"),
    "probability_statistics": ("probability_statistics",),
    "programming": ("programming", "functional_programming"),
    "data_structures_algorithms": ("algorithms_data_structures",),
    "databases": ("databases",),
    "operating_systems": ("operating_systems",),
    "networks": ("computer_networks",),
    "architecture": ("computer_architecture", "digital_logic"),
    "software_engineering": ("software_engineering",),
    "machine_learning": ("machine_learning",),
    "signals_electronics": ("electronics_signals",),
    "physics": ("physics",),
}


def with_confirmed(conn: Conn, user_id: UUID, areas: dict[str, AreaFact]) -> dict[str, AreaFact]:
    """Add to each broad area the home credits of the topics the user confirmed."""
    rows = conn.execute(
        "select c.code, c.name, c.credits, f.topics from app.academic_course c "
        "left join app.course_fact f on f.course_id = c.id and f.user_id = c.user_id where c.user_id = %s",
        [user_id],
    ).fetchall()
    if not any(r["topics"] is not None for r in rows):
        return areas
    open_courses = sum(r["topics"] is None for r in rows)
    for key, wanted in _AREA_TOPICS.items():
        for r in rows:
            share = sum((Decimal(t["share"]) for t in r["topics"] or [] if t["topic"] in wanted), Decimal(0))
            if not share or r["credits"] is None:
                continue
            area = areas.setdefault(key, AreaFact(area_rules.LABELS[key]))
            area.confirmed.append(" ".join(x for x in (r["code"], r["name"]) if x) or "a subject")
            area.confirmed_credits += (r["credits"] * share).quantize(Decimal("0.01"))
        if key in areas:
            areas[key].unconfirmed = open_courses
    return areas


def _programme(conn: Conn, user_id: UUID, programme_id: UUID, active: str) -> dict:
    row = conn.execute(
        "select p.id, p.pass_grade, u.country from app.programme p "
        "join app.university u on u.id = p.university_id and u.user_id = p.user_id "
        "where p.id = %s and p.user_id = %s",
        [programme_id, user_id],
    ).fetchone()
    if not row:
        raise api_error(404, "programme_not_found", "That programme no longer exists.")
    countries.require(row["country"], active, "see this")
    countries.require("de", active, "match credits")
    return row


def save_rules(conn: Conn, user_id: UUID, programme_id: UUID, rules: CreditRules, active: str) -> None:
    _programme(conn, user_id, programme_id, active)
    if any(t not in topic_rules.LABELS for a in rules.areas for t in a.topics):
        raise api_error(422, "bad_topic", "Choose one of the listed topics.")
    _upsert(
        conn, "credit_rule", "programme_id", {"programme_id": programme_id, "user_id": user_id},
        {"rules": Jsonb(rules.model_dump(mode="json"))},
    )


def summaries(conn: Conn, user_id: UUID, facts: Facts, today: date) -> list[CreditSummary]:
    """Every German programme with rules, measured against the same courses."""
    ids = conn.execute(
        "select r.programme_id from app.credit_rule r "
        "join app.programme p on p.id = r.programme_id and p.user_id = r.user_id "
        "join app.university u on u.id = p.university_id and u.user_id = p.user_id "
        "where r.user_id = %s and u.country = 'de'",
        [user_id],
    ).fetchall()
    if not ids:
        return []
    rows = _courses(conn, user_id)
    out = []
    for row in ids:
        found = match(conn, user_id, row["programme_id"], facts, today, rows)
        if found.areas:
            out.append(CreditSummary(
                programme_id=row["programme_id"], outcome=found.outcome, message=found.message,
                total_missing=found.total_missing, areas_met=sum(a.missing == 0 for a in found.areas),
                areas_total=len(found.areas),
            ))
    return out


def match(
    conn: Conn, user_id: UUID, programme_id: UUID, facts: Facts, today: date, rows: list[dict] | None = None,
) -> CreditMatch:
    programme = _programme(conn, user_id, programme_id, facts.country)
    stored = conn.execute(
        "select rules from app.credit_rule where programme_id = %s and user_id = %s", [programme_id, user_id]
    ).fetchone()
    rules = CreditRules(**stored["rules"]) if stored else CreditRules()
    s = settings(conn, user_id)
    method = rules.method or s.method
    target = rules.degree_ects or degree_ects(conn, user_id, s)[0]
    hours = rules.hours_per_ects or s.hours_per_ects

    rows = _courses(conn, user_id) if rows is None else rows
    courses = [_engine_course(c) for c in rows]
    counted, unreviewed, graded = [], [], []
    transcript = Decimal(0)
    discounted = []
    for row, course in zip(rows, courses):
        ects = curricular.ects_of(course, courses, s, method, target, hours)
        if ects is not None:
            graded.append((course, ects))
            if course.status == "completed":
                transcript += ects
        if not curricular.counts_for_areas(course, rules):
            continue
        if ects is None or course.topics is None:
            unreviewed.append(course.label)
        if ects is None:
            continue
        repeat = row["repeats"]
        if repeat and rules.overlap == "discount":
            ects = ects * (100 - repeat.percent) / 100
            discounted.append(f"{course.label} ({repeat.percent:.0f}%)")
        counted.append((course, ects))

    areas = curricular.area_results(rules, curricular.allocate(rules, counted), counted)
    passing = rules.pass_grade if rules.pass_grade is not None else programme["pass_grade"]
    average = facts.cgpa
    if rules.grade_best_ects:
        average = curricular.best_average(graded, rules.grade_best_ects)
    grade = curricular.german_grade(average, facts.cgpa_top, passing, rules.grade_decimals)
    outcome, message = curricular.decide(rules, areas, target, len(unreviewed))
    if not courses and rules.areas:
        outcome, message = "cannot_tell", "No courses are in your profile yet."

    notes = []
    if note := curricular.missing_setting(s, method):
        notes.append(note)
    if discounted:
        notes.append("Reduced for repeated content: " + ", ".join(discounted) + ".")
    elif rules.areas and (repeats := [c["name"] for c in rows if c["repeats"]]):
        notes.append("Content repeats in " + ", ".join(filter(None, repeats)) + "; this programme's rules count it in full.")
    if rules.min_transcript_ects and transcript < rules.min_transcript_ects:
        notes.append(
            f"You have {curricular.round2(transcript)} completed ECTS; {rules.min_transcript_ects:f} "
            "must be on your transcript to apply."
        )
    if grade is None:
        notes.append("The German grade needs your CGPA, your grading scale and the lowest passing grade.")
    if rules.areas and (note := curricular.stale(rules.checked_on, today)):
        notes.append(note)

    sources = conn.execute(
        "select p.id::text as key, u.name || ': ' || p.name as label from app.credit_rule r "
        "join app.programme p on p.id = r.programme_id and p.user_id = r.user_id "
        "join app.university u on u.id = p.university_id and u.user_id = p.user_id "
        "where r.user_id = %s and r.programme_id <> %s and u.country = 'de' order by 2",
        [user_id, programme_id],
    ).fetchall()
    return CreditMatch(
        rules=rules, outcome=outcome, message=message, degree_ects=target,
        total_missing=sum((a.missing for a in areas), Decimal(0)), german_grade=grade, areas=areas,
        points=curricular.points_result(rules, areas, grade), unreviewed=unreviewed, notes=notes,
        topics=_CHOICES, sources=[TopicChoice(**r) for r in sources],
    )
