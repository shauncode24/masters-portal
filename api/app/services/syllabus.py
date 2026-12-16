"""Syllabus sections: storing a split, linking sections to courses, and the prerequisite areas."""

import json
from decimal import Decimal
from uuid import UUID

from ..db import Conn
from ..errors import api_error
from psycopg.types.json import Jsonb
from ..pipeline import areas as area_rules
from ..pipeline import syllabus as rules
from ..pipeline.tidy import clean
from ..schemas_syllabus import (
    AreaOut, CourseRow, EvidenceOut, Keyword, SyllabusSectionDetail, SyllabusSection, SyllabusCounts,
    SyllabusFile, SyllabusOverview,
)
from .eligibility import AreaFact

_EXCERPT = 240
_missing = api_error(404, "section_not_found", "That section no longer exists.")

_SECTION_SQL = """
    select s.id, s.document_id, coalesce(d.title, 'Added by you') as document_title, s.code, s.title, s.page_start,
           s.page_end, s.status, s.method, s.score, s.course_id, s.suggested_course_id,
           s.decided, left(s.body, %(excerpt)s) as excerpt, length(s.body) as length {body}
    from app.syllabus_section s
    left join app.document d on d.id = s.document_id and d.user_id = s.user_id
    where s.user_id = %(user)s and d.superseded_by is null and not s.removed {more}
    order by d.created_at, s.position
"""


def _effective(row: dict) -> dict:
    """A link to a course that was deleted is no link."""
    if row["status"] in ("auto", "confirmed") and row["course_id"] is None:
        row = {**row, "status": "unmatched", "method": None, "score": None}
    if row["status"] == "suggested" and row["suggested_course_id"] is None:
        row = {**row, "status": "unmatched", "method": None, "score": None}
    return row


def _sections(conn: Conn, user_id: UUID, body: bool = False, section_id: UUID | None = None) -> list[dict]:
    sql = _SECTION_SQL.format(
        body=", s.body, s.edited" if body else "", more="and s.id = %(id)s" if section_id else ""
    )
    rows = conn.execute(sql, {"user": user_id, "excerpt": _EXCERPT, "id": section_id}).fetchall()
    for row in rows:
        # A corrected section is what counts from then on.
        if row.get("edited") is not None:
            row["body"] = _plain(row["edited"])
    return [_effective(r) for r in rows]


def _plain(blocks: list[dict]) -> str:
    lines: list[str] = []
    for block in blocks:
        if block["kind"] == "text":
            lines += [block["heading"], *block["lines"]]
        else:
            lines += [" ".join(c["text"] for c in row if c["text"]) for row in block["rows"]]
    return "\n".join(line for line in lines if line)


def _courses(conn: Conn, user_id: UUID) -> list[dict]:
    return conn.execute(
        "select c.id, s.number as semester, c.code, c.name, c.credits "
        "from app.academic_course c join app.semester s on s.id = c.semester_id and s.user_id = c.user_id "
        "where c.user_id = %s order by s.number, c.position",
        [user_id],
    ).fetchall()


def _files(conn: Conn, user_id: UUID) -> list[SyllabusFile]:
    rows = conn.execute(
        "select d.id, d.title, d.extraction, d.extraction_note as note, "
        "(select count(*) from app.syllabus_section s where s.document_id = d.id and not s.removed) as sections "
        "from app.document d where d.user_id = %s and d.slot = 'syllabus' and d.superseded_by is null "
        "order by d.created_at",
        [user_id],
    ).fetchall()
    return [SyllabusFile(**r) for r in rows]


def _linked(section: dict) -> bool:
    return section["status"] in ("auto", "confirmed")


def _by_course(courses: list[dict], sections: list[dict], key: str) -> dict[UUID, list[dict]]:
    """Course to the sections that name it in `key`.

    A marksheet can list one code twice (a subject and its tutorial) while the syllabus
    describes it once, so a course without a section of its own takes that of its code.
    """
    own: dict[UUID, list[dict]] = {}
    for s in sections:
        if s[key]:
            own.setdefault(s[key], []).append(s)
    by_code: dict[str, list[dict]] = {}
    for c in courses:
        if code := rules.normal_code(c["code"]):
            by_code.setdefault(code, []).extend(own.get(c["id"], []))
    return {
        c["id"]: found for c in courses
        if (found := own.get(c["id"]) or by_code.get(rules.normal_code(c["code"])))
    }


def course_texts(conn: Conn, user_id: UUID) -> list[area_rules.CourseText]:
    """Each course with the text of the sections linked to it."""
    courses = _courses(conn, user_id)
    linked = [s for s in _sections(conn, user_id, body=True) if _linked(s)]
    text = {
        course: [f"{s['title']}\n{s['body']}" for s in found]
        for course, found in _by_course(courses, linked, "course_id").items()
    }
    return [
        area_rules.CourseText(
            str(c["id"]), c["code"], c["name"], c["semester"],
            float(c["credits"]) if c["credits"] is not None else None,
            "\n".join(text.get(c["id"], [])),
        )
        for c in courses
    ]


def _rationale(e: area_rules.Evidence) -> str:
    words = ", ".join(
        f"“{area_rules.show(kw)}”" + (f" ×{n}" if n > 1 else "") for kw, n in e.keywords[:4]
    )
    where = "in its syllabus" if e.source == "syllabus" else "in the course name (no syllabus linked)"
    return f"{words} {where}."


def areas(conn: Conn, user_id: UUID) -> list[AreaOut]:
    found = area_rules.suggest(course_texts(conn, user_id))
    result = []
    for key, label, _ in area_rules.AREAS:
        evidence = found.get(key)
        if not evidence:
            continue
        known = [Decimal(str(e.course.credits)) for e in evidence if e.course.credits is not None]
        result.append(
            AreaOut(
                key=key,
                label=label,
                credits=sum(known, Decimal(0)) if known else None,
                credits_missing=len(evidence) - len(known),
                evidence=[
                    EvidenceOut(
                        course_id=UUID(e.course.course_id), code=e.course.code, name=e.course.name,
                        semester=e.course.semester, credits=e.course.credits, source=e.source,
                        strength=e.strength,
                        keywords=[Keyword(word=area_rules.show(kw), count=n) for kw, n in e.keywords],
                        rationale=_rationale(e),
                    )
                    for e in sorted(evidence, key=lambda e: (e.source != "syllabus", e.strength != "strong"))
                ],
            )
        )
    return result


def overview(conn: Conn, user_id: UUID) -> SyllabusOverview:
    sections = _sections(conn, user_id)
    courses = _courses(conn, user_id)
    by_course = _by_course(courses, [s for s in sections if _linked(s)], "course_id")
    pending = _by_course(
        courses, [s for s in sections if s["status"] == "suggested"], "suggested_course_id"
    )

    rows = []
    for c in courses:
        ids = [s["id"] for s in by_course.get(c["id"], [])]
        status = "covered" if ids else "to_confirm" if c["id"] in pending else "missing"
        rows.append(CourseRow(**c, status=status, section_ids=ids))

    counts = SyllabusCounts(
        sections=len(sections),
        linked=sum(_linked(s) for s in sections),
        to_confirm=sum(s["status"] == "suggested" for s in sections),
        unmatched=sum(s["status"] == "unmatched" for s in sections),
        courses=len(rows),
        courses_covered=sum(r.status == "covered" for r in rows),
        courses_missing=sum(r.status == "missing" for r in rows),
    )
    return SyllabusOverview(
        files=_files(conn, user_id),
        sections=[SyllabusSection(**s) for s in sections],
        courses=rows,
        areas=areas(conn, user_id),
        counts=counts,
    )


def section_detail(conn: Conn, user_id: UUID, section_id: UUID) -> SyllabusSectionDetail:
    rows = _sections(conn, user_id, body=True, section_id=section_id)
    if not rows:
        raise _missing
    row = rows[0]
    return SyllabusSectionDetail(
        **{**row, "edited": row["edited"] is not None, "blocks": row["edited"] or []}
    )


def edit(conn: Conn, user_id: UUID, section_id: UUID, blocks: list[dict] | None) -> None:
    """Save the user's corrections, or with none go back to what was read."""
    if blocks is not None and len(json.dumps(blocks)) > 200_000:
        raise api_error(413, "syllabus_too_long", "That is too long for one subject.")
    updated = conn.execute(
        "update app.syllabus_section set edited = %s "
        "where id = %s and user_id = %s and not removed",
        [None if blocks is None else Jsonb(blocks), section_id, user_id],
    )
    if updated.rowcount != 1:
        raise _missing


def link(conn: Conn, user_id: UUID, section_id: UUID, course_id: UUID | None) -> None:
    """The user's decision. A section with no course is kept, as one that belongs to none."""
    if course_id and not conn.execute(
        "select 1 from app.academic_course where id = %s and user_id = %s", [course_id, user_id]
    ).fetchone():
        raise api_error(404, "course_not_found", "That subject no longer exists.")
    updated = conn.execute(
        "update app.syllabus_section set course_id = %s, suggested_course_id = null, decided = true, "
        "status = %s where id = %s and user_id = %s and not removed",
        [course_id, "confirmed" if course_id else "unmatched", section_id, user_id],
    )
    if updated.rowcount != 1:
        raise _missing


def confirm(conn: Conn, user_id: UUID, section_id: UUID) -> None:
    """Accept what was suggested, or the match that was made by code."""
    row = conn.execute(
        "select status, course_id, suggested_course_id from app.syllabus_section "
        "where id = %s and user_id = %s and not removed",
        [section_id, user_id],
    ).fetchone()
    if row is None:
        raise _missing
    target = row["suggested_course_id"] if row["status"] == "suggested" else row["course_id"]
    if target is None:
        raise api_error(409, "nothing_to_confirm", "There is no suggested subject to confirm.")
    link(conn, user_id, section_id, target)


def add_typed(conn: Conn, user_id: UUID, course_id: UUID, text: str) -> None:
    """A syllabus the user gave for one subject. It replaces one they gave for it before."""
    course = conn.execute(
        "select code, name from app.academic_course where id = %s and user_id = %s",
        [course_id, user_id],
    ).fetchone()
    if course is None:
        raise api_error(404, "course_not_found", "That subject no longer exists.")
    body = clean(text).strip()
    if not body:
        raise api_error(422, "no_syllabus_text", "There is no syllabus text to save.")
    conn.execute(
        "delete from app.syllabus_section "
        "where user_id = %s and course_id = %s and document_id is null",
        [user_id, course_id],
    )
    conn.execute(
        "insert into app.syllabus_section (user_id, code, title, body, status, course_id, decided) "
        "values (%s, %s, %s, %s, 'confirmed', %s, true)",
        [user_id, course["code"], course["name"] or "", body, course_id],
    )


def remove(conn: Conn, user_id: UUID, section_id: UUID) -> None:
    """Hide a section the user does not want. It counts as decided, so a re-split keeps it hidden."""
    updated = conn.execute(
        "update app.syllabus_section set removed = true, decided = true, status = 'unmatched', "
        "method = null, score = null, course_id = null, suggested_course_id = null "
        "where id = %s and user_id = %s and not removed",
        [section_id, user_id],
    )
    if updated.rowcount != 1:
        raise _missing


def rematch(conn: Conn, user_id: UUID) -> None:
    """Match again after the subjects change, so that a marksheet added later finds its syllabus.

    Sections that are linked, or that the user decided on, stay as they are.
    """
    sections = _sections(conn, user_id, body=True)
    waiting = [s for s in sections if not s["decided"] and not _linked(s)]
    if not waiting:
        return
    courses = _courses(conn, user_id)
    taken = {s["course_id"] for s in sections if _linked(s)}
    # A course that shares a linked one's code already has that syllabus.
    covered = {rules.normal_code(c["code"]) for c in courses if c["id"] in taken} - {""}
    links = rules.match(
        [
            rules.Section(s["code"] or "", s["title"], s["body"], s["page_start"], s["page_end"])
            for s in waiting
        ],
        [
            rules.Course(str(c["id"]), c["code"], c["name"])
            for c in courses
            if c["id"] not in taken and rules.normal_code(c["code"]) not in covered
        ],
    )
    for i, section in enumerate(waiting):
        _set_link(conn, user_id, section["id"], links.get(i))


def _set_link(conn: Conn, user_id: UUID, section_id: UUID, found: rules.Link | None) -> None:
    conn.execute(
        "update app.syllabus_section set status = %s, method = %s, score = %s, course_id = %s, "
        "suggested_course_id = %s where id = %s and user_id = %s",
        [
            found.status if found else "unmatched",
            found.method if found else None,
            found.score if found else None,
            found.course_id if found and found.status == "auto" else None,
            found.course_id if found and found.status == "suggested" else None,
            section_id,
            user_id,
        ],
    )


def store(
    conn: Conn, user_id: UUID, document_id: UUID, found: list[rules.Section]
) -> dict[str, int]:
    """Replace the undecided sections of one file with a new split, then match them."""
    kept = conn.execute(
        "select code, title, course_id from app.syllabus_section "
        "where document_id = %s and user_id = %s and (decided or edited is not null)",
        [document_id, user_id],
    ).fetchall()
    conn.execute(
        "delete from app.syllabus_section "
        "where document_id = %s and user_id = %s and not decided and edited is null",
        [document_id, user_id],
    )
    known = {(rules.normal_code(k["code"]), k["title"].strip().lower()) for k in kept}
    fresh = [s for s in found if (rules.normal_code(s.code), s.title.strip().lower()) not in known]
    # A subject the user already linked is not offered to another section.
    used = {str(k["course_id"]) for k in kept if k["course_id"]}
    courses = [
        rules.Course(str(c["id"]), c["code"], c["name"])
        for c in _courses(conn, user_id) if str(c["id"]) not in used
    ]
    links = rules.match(fresh, courses)
    start = conn.execute(
        "select coalesce(max(position) + 1, 0) as n from app.syllabus_section where document_id = %s",
        [document_id],
    ).fetchone()["n"]
    for i, s in enumerate(fresh):
        found_link = links.get(i)
        conn.execute(
            """
            insert into app.syllabus_section (user_id, document_id, position, code, title, body,
              page_start, page_end, status, method, score, course_id, suggested_course_id)
            values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            [
                user_id, document_id, start + i, s.code, s.title, s.body, s.page_start, s.page_end,
                found_link.status if found_link else "unmatched",
                found_link.method if found_link else None,
                found_link.score if found_link else None,
                found_link.course_id if found_link and found_link.status == "auto" else None,
                found_link.course_id if found_link and found_link.status == "suggested" else None,
            ],
        )
    values = list(links.values())
    return {
        "sections": len(fresh),
        "linked": sum(v.status == "auto" for v in values),
        "to_confirm": sum(v.status == "suggested" for v in values),
        "unmatched": len(fresh) - len(values),
        "kept": len(kept),
    }


def area_facts(conn: Conn, user_id: UUID) -> dict[str, AreaFact]:
    """The areas in a form the programme check can use."""
    result = {}
    for area in areas(conn, user_id):
        courses = []
        for e in area.evidence:
            name = " ".join(x for x in (e.code, e.name) if x) or "a subject"
            credits = f"{e.credits:g} credits" if e.credits is not None else "credits missing"
            courses.append(f"{name} ({credits}, {'syllabus' if e.source == 'syllabus' else 'name only'})")
        result[area.key] = AreaFact(
            area.label, courses, area.credits or Decimal(0), area.credits_missing
        )
    return result
