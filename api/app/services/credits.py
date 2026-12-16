"""Reads what the credit matching needs, stores what the user enters and runs the rules."""

from datetime import date
from decimal import Decimal
from uuid import UUID

from psycopg.types.json import Jsonb

from .. import countries
from ..db import Conn
from ..errors import api_error
from ..pipeline import topics as topic_rules
from ..schemas_credits import (
    CourseCredit, CourseFactIn, CreditMatch, CreditOverview, CreditRules, CreditSettings, TopicChoice, TopicShare,
)
from . import curricular, syllabus
from .eligibility import Facts

_SETTINGS = tuple(CreditSettings.model_fields)
_CHOICES = [TopicChoice(key=key, label=label) for key, label, _ in topic_rules.TOPICS]


def settings(conn: Conn, user_id: UUID) -> CreditSettings:
    row = conn.execute("select * from app.credit_setting where user_id = %s", [user_id]).fetchone()
    return CreditSettings(**{f: row[f] for f in _SETTINGS}) if row else CreditSettings()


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
    if values.get("topics") is not None:
        if any(t.topic not in topic_rules.LABELS for t in data.topics):
            raise api_error(422, "bad_topic", "Choose one of the listed topics.")
        values["topics"] = Jsonb([{"topic": t.topic, "share": str(t.share)} for t in data.topics])
    if values:
        _upsert(conn, "course_fact", "course_id", {"course_id": course_id, "user_id": user_id}, values)


def confirm_suggested(conn: Conn, user_id: UUID) -> None:
    """Accept the suggestion for every course the user has not decided on. Courses without one stay open."""
    for c in _courses(conn, user_id):
        if c["topics"] is None and c["suggested"]:
            save_course(conn, user_id, c["course_id"], CourseFactIn(topics=c["suggested"]))


def _courses(conn: Conn, user_id: UUID) -> list[dict]:
    rows = conn.execute(
        "select c.id, s.number as semester, c.code, c.name, c.credits, c.grade, c.marks, c.grade_points, "
        "f.kind, f.status, f.weekly_hours, f.ects_override, f.topics "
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
        out.append({
            "course_id": r["id"], "semester": r["semester"], "code": r["code"], "name": r["name"],
            "credits": r["credits"],
            "kind": r["kind"] or curricular.kind_of(r["name"]),
            "status": r["status"] or curricular.status_of(r["grade"], r["marks"], r["grade_points"]),
            "weekly_hours": r["weekly_hours"], "ects_override": r["ects_override"],
            "topics": None if r["topics"] is None else [TopicShare(**t) for t in r["topics"]],
            "suggested": [TopicShare(topic=k, share=v) for k, v in found],
            "suggested_from": basis, "has_syllabus": bool(body),
        })
    return out


def _engine_course(c: dict) -> curricular.Course:
    return curricular.Course(
        id=str(c["course_id"]),
        label=" ".join(x for x in (c["code"], c["name"]) if x) or "Unnamed subject",
        credits=c["credits"], kind=c["kind"], status=c["status"], weekly_hours=c["weekly_hours"],
        ects_override=c["ects_override"],
        topics=None if c["topics"] is None else [(t.topic, t.share) for t in c["topics"]],
    )


def overview(conn: Conn, user_id: UUID) -> CreditOverview:
    s = settings(conn, user_id)
    rows = _courses(conn, user_id)
    courses = [_engine_course(c) for c in rows]
    totals = {"completed": Decimal(0), "in_progress": Decimal(0), "failed": Decimal(0)}
    out = []
    for row, course in zip(rows, courses):
        ects = curricular.ects_of(course, courses, s, s.method, s.target_ects, s.hours_per_ects)
        totals[course.status] += ects or 0
        out.append(CourseCredit(**row, ects=None if ects is None else curricular.round2(ects)))
    notes = []
    if note := curricular.missing_setting(s, s.method):
        notes.append(note)
    if s.method == "contact_hours" and any(c.weekly_hours is None for c in courses):
        notes.append("Enter the weekly hours of each course.")
    return CreditOverview(
        settings=s, topics=_CHOICES, courses=out, completed_ects=curricular.round2(totals["completed"]),
        in_progress_ects=curricular.round2(totals["in_progress"]), notes=notes,
    )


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


def match(conn: Conn, user_id: UUID, programme_id: UUID, facts: Facts, today: date) -> CreditMatch:
    programme = _programme(conn, user_id, programme_id, facts.country)
    stored = conn.execute(
        "select rules from app.credit_rule where programme_id = %s and user_id = %s", [programme_id, user_id]
    ).fetchone()
    rules = CreditRules(**stored["rules"]) if stored else CreditRules()
    s = settings(conn, user_id)
    method = rules.method or s.method
    target = rules.degree_ects or s.target_ects
    hours = rules.hours_per_ects or s.hours_per_ects

    courses = [_engine_course(c) for c in _courses(conn, user_id)]
    counted, unreviewed = [], []
    for course in courses:
        if course.status == "failed" or course.kind in curricular.OUTSIDE_AREAS:
            continue
        ects = curricular.ects_of(course, courses, s, method, target, hours)
        if ects is None or course.topics is None:
            unreviewed.append(course.label)
        if ects is not None:
            counted.append((course, ects))

    areas = curricular.area_results(rules, curricular.allocate(rules, counted))
    passing = rules.pass_grade if rules.pass_grade is not None else programme["pass_grade"]
    grade = curricular.german_grade(facts.cgpa, facts.cgpa_top, passing, rules.grade_decimals)
    outcome, message = curricular.decide(rules, areas, target, len(unreviewed))
    if not courses and rules.areas:
        outcome, message = "cannot_tell", "No courses are in your profile yet."

    notes = []
    if note := curricular.missing_setting(s, method):
        notes.append(note)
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
