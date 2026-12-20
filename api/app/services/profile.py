"""The profile: reading it whole, and saving each part with its provenance."""

from datetime import date
from uuid import UUID

from psycopg import sql
from psycopg.types.json import Jsonb

from .. import clock
from ..db import Conn
from ..schemas import Preferences
from ..schemas_profile import (
    Passport,
    Aps,
    ApsIn,
    Calc,
    CalcFlag,
    Document,
    EducationIn,
    EducationOut,
    ExperienceIn,
    ExperienceOut,
    GradingScaleIn,
    Personal,
    PersonalIn,
    Profile,
    SectionStatus,
    SemesterIn,
    SemesterOut,
    TestIn,
    TestOut,
    UploadSlot,
)
from .. import countries
from . import marks, provenance
from .crypto import FieldCipher
from .documents import list_documents

# The columns whose origin is worth recording, per record type.
TRACKED = {
    "education": {
        "institution", "board", "stream", "start_year", "end_year",
        "printed_percentage", "printed_cgpa", "total_semesters",
    },
    "subject": {"code", "name", "marks", "maximum", "grade"},
    "semester": {"printed_gpa"},
    "course": {"code", "name", "grade", "marks", "maximum", "credits", "grade_points"},
    "test": {"name", "test_date", "expiry_date", "score", "sections"},
    "aps": {"status", "applied_on", "issued_on", "certificate_number"},
}
TABLES = {
    "education": "education_record",
    "subject": "subject_row",
    "semester": "semester",
    "course": "academic_course",
    "test": "test_record",
}
_SECRET = ("date_of_birth", "passport_number")


# Writing ----------------------------------------------------------------------


def insert_row(conn: Conn, table: str, values: dict) -> dict:
    query = sql.SQL("insert into app.{} ({}) values ({}) returning *").format(
        sql.Identifier(table),
        sql.SQL(", ").join(map(sql.Identifier, values)),
        sql.SQL(", ").join(sql.Placeholder() * len(values)),
    )
    return conn.execute(query, [_adapt(v) for v in values.values()]).fetchone()


def update_row(conn: Conn, table: str, row_id: UUID, user_id: UUID, values: dict) -> None:
    if not values:
        return
    query = sql.SQL("update app.{} set {} where id = %s and user_id = %s").format(
        sql.Identifier(table),
        sql.SQL(", ").join(
            sql.SQL("{} = {}").format(sql.Identifier(c), sql.Placeholder()) for c in values
        ),
    )
    conn.execute(query, [*(_adapt(v) for v in values.values()), row_id, user_id])


def _adapt(value):
    return Jsonb(value) if isinstance(value, (list, dict)) else value


def _save(conn: Conn, user_id: UUID, record_type: str, values: dict, row: dict | None, keys=None):
    """Insert or update one record, marking what the user changed as theirs."""
    table = TABLES[record_type]
    if row is None:
        row_id = insert_row(conn, table, {"user_id": user_id, **(keys or {}), **values})["id"]
        changed = [k for k, v in values.items() if v not in (None, [])]
    else:
        row_id = row["id"]
        changes = {k: v for k, v in values.items() if row[k] != v}
        update_row(conn, table, row_id, user_id, changes)
        changed = list(changes)
    provenance.mark_manual(
        conn, user_id, record_type, row_id, [k for k in changed if k in TRACKED[record_type]]
    )
    return row_id


def _sync_rows(
    conn: Conn, user_id: UUID, record_type: str, parent: str, parent_id: UUID, rows: list
) -> None:
    """Make the stored rows of one parent match the submitted list, keeping ids."""
    query = sql.SQL("select * from app.{} where user_id = %s and {} = %s").format(
        sql.Identifier(TABLES[record_type]), sql.Identifier(parent)
    )
    existing = {row["id"]: row for row in conn.execute(query, [user_id, parent_id])}
    for position, item in enumerate(rows):
        old = existing.pop(item.id, None) if item.id else None
        values = item.model_dump(exclude={"id"})
        values["position"] = position
        _save(conn, user_id, record_type, values, old, {parent: parent_id})
    _delete(conn, user_id, record_type, list(existing))


def _delete(conn: Conn, user_id: UUID, record_type: str, ids: list[UUID]) -> None:
    if not ids:
        return
    query = sql.SQL("delete from app.{} where user_id = %s and id = any(%s)").format(
        sql.Identifier(TABLES[record_type])
    )
    conn.execute(query, [user_id, ids])
    provenance.forget(conn, user_id, record_type, ids)


def save_personal(conn: Conn, user_id: UUID, data: PersonalIn, cipher: FieldCipher) -> None:
    values = data.model_dump(exclude=set(_SECRET))
    birth = data.date_of_birth.isoformat() if data.date_of_birth else None
    values["date_of_birth_enc"] = cipher.encrypt(birth, user_id, "date_of_birth")
    values["passport_number_enc"] = cipher.encrypt(data.passport_number, user_id, "passport_number")

    columns = sql.SQL(", ").join(map(sql.Identifier, values))
    updates = sql.SQL(", ").join(
        sql.SQL("{c} = excluded.{c}").format(c=sql.Identifier(c)) for c in values
    )
    query = sql.SQL(
        "insert into app.personal_detail (user_id, {}) values (%s, {}) "
        "on conflict (user_id) do update set {}"
    ).format(columns, sql.SQL(", ").join(sql.Placeholder() * len(values)), updates)
    conn.execute(query, [user_id, *values.values()])


def education_row(conn: Conn, user_id: UUID, level: str) -> dict | None:
    return conn.execute(
        "select * from app.education_record where user_id = %s and level = %s for update",
        [user_id, level],
    ).fetchone()


def save_education(conn: Conn, user_id: UUID, level: str, data: EducationIn) -> None:
    row = education_row(conn, user_id, level)
    values = data.model_dump(exclude={"subjects"})
    record = _save(conn, user_id, "education", values, row, {"level": level})
    if level != "bachelor":
        _sync_rows(conn, user_id, "subject", "education_id", record, data.subjects)


def semester_row(conn: Conn, user_id: UUID, number: int) -> dict | None:
    return conn.execute(
        "select * from app.semester where user_id = %s and number = %s for update",
        [user_id, number],
    ).fetchone()


def save_semester(conn: Conn, user_id: UUID, number: int, data: SemesterIn) -> None:
    row = semester_row(conn, user_id, number)
    values = {"printed_gpa": data.printed_gpa}
    semester = _save(conn, user_id, "semester", values, row, {"number": number})
    _sync_rows(conn, user_id, "course", "semester_id", semester, data.courses)


def delete_semester(conn: Conn, user_id: UUID, number: int) -> bool:
    row = semester_row(conn, user_id, number)
    if row is None:
        return False
    courses = conn.execute(
        "select id from app.academic_course where semester_id = %s and user_id = %s",
        [row["id"], user_id],
    ).fetchall()
    _delete(conn, user_id, "course", [c["id"] for c in courses])
    _delete(conn, user_id, "semester", [row["id"]])
    return True


def save_grading_scale(conn: Conn, user_id: UUID, data: GradingScaleIn) -> None:
    # A grade listed twice keeps its last value.
    entries = {marks.grade_key(e.grade): str(e.points) for e in data.entries}
    conn.execute(
        "insert into app.grading_scale (user_id, entries) values (%s, %s) "
        "on conflict (user_id) do update set entries = excluded.entries",
        [user_id, Jsonb([{"grade": g, "points": p} for g, p in entries.items()])],
    )


def test_row(conn: Conn, user_id: UUID, test_id: UUID) -> dict | None:
    return conn.execute(
        "select * from app.test_record where id = %s and user_id = %s for update",
        [test_id, user_id],
    ).fetchone()


def save_test(conn: Conn, user_id: UUID, data: TestIn, row: dict | None) -> UUID:
    if data.use_score:
        conn.execute(
            "update app.test_record set use_score = false "
            "where user_id = %s and lower(name) = lower(%s) and id is distinct from %s",
            [user_id, data.name, row["id"] if row else None],
        )
    return _save(conn, user_id, "test", data.model_dump(), row)


def _release_documents(conn: Conn, user_id: UUID, slot: str) -> None:
    conn.execute(
        "update app.document set slot = 'other' where user_id = %s and slot = %s", [user_id, slot]
    )


def delete_test(conn: Conn, user_id: UUID, test_id: UUID) -> bool:
    if test_row(conn, user_id, test_id) is None:
        return False
    _delete(conn, user_id, "test", [test_id])
    _release_documents(conn, user_id, f"test:{test_id}")
    return True


def save_aps(conn: Conn, user_id: UUID, data: ApsIn) -> None:
    row = conn.execute(
        "select * from app.aps_record where user_id = %s for update", [user_id]
    ).fetchone()
    values = data.model_dump()
    conn.execute(
        """
        insert into app.aps_record (user_id, status, applied_on, issued_on, certificate_number)
        values (%(user_id)s, %(status)s, %(applied_on)s, %(issued_on)s, %(certificate_number)s)
        on conflict (user_id) do update set status = excluded.status,
          applied_on = excluded.applied_on, issued_on = excluded.issued_on,
          certificate_number = excluded.certificate_number
        """,
        {"user_id": user_id, **values},
    )
    changed = [k for k, v in values.items() if v != (row[k] if row else None)]
    # APS is one row per user, so the user id stands for the record.
    provenance.mark_manual(conn, user_id, "aps", user_id, changed)


def save_experience(conn: Conn, user_id: UUID, data: ExperienceIn, item_id: UUID | None) -> bool:
    values = data.model_dump()
    if item_id is None:
        insert_row(conn, "experience_project", {"user_id": user_id, **values})
        return True
    found = conn.execute(
        "select 1 from app.experience_project where id = %s and user_id = %s", [item_id, user_id]
    ).fetchone()
    if found:
        update_row(conn, "experience_project", item_id, user_id, values)
    return bool(found)


def delete_experience(conn: Conn, user_id: UUID, item_id: UUID) -> bool:
    deleted = conn.execute(
        "delete from app.experience_project where id = %s and user_id = %s", [item_id, user_id]
    ).rowcount
    if deleted:
        _release_documents(conn, user_id, f"experience:{item_id}")
    return bool(deleted)


# Reading ----------------------------------------------------------------------


def read_personal(conn: Conn, user_id: UUID, cipher: FieldCipher) -> Personal:
    row = conn.execute(
        "select * from app.personal_detail where user_id = %s", [user_id]
    ).fetchone()
    if row is None:
        return Personal()
    return Personal(
        **row,
        date_of_birth=cipher.decrypt(row["date_of_birth_enc"], user_id, "date_of_birth"),
        passport_number=cipher.decrypt(row["passport_number_enc"], user_id, "passport_number"),
    )


def _calc(result: marks.Result) -> Calc:
    flags = [CalcFlag(code=f.code, message=f.message) for f in result.flags]
    return Calc(value=result.value, credits=result.credits, flags=flags)


def _rows(conn: Conn, table: str, user_id: UUID, order: str) -> list[dict]:
    query = sql.SQL("select * from app.{} where user_id = %s order by {}").format(
        sql.Identifier(table), sql.SQL(order)
    )
    return conn.execute(query, [user_id]).fetchall()


def _grouped(rows: list[dict], key: str) -> dict[UUID, list[dict]]:
    groups: dict[UUID, list[dict]] = {}
    for row in rows:
        groups.setdefault(row[key], []).append(row)
    return groups


def passport_status(expiry: date | None, preferences: Preferences, today: date) -> Passport | None:
    """It must outlast today, and the chosen intake, by the warning period."""
    from .finance import add_months  # finance imports this module

    if not expiry:
        return None
    intake = preferences.intake.get(preferences.country)
    start = date(intake.year, countries.INTAKE_MONTH[intake.term], 1) if intake else today
    needed = add_months(max(today, start), countries.PASSPORT_WARNING_MONTHS)
    status = "expired" if expiry < today else "expiring" if expiry < needed else "valid"
    return Passport(status=status, needed_until=needed)


def read_profile(
    conn: Conn, user_id: UUID, cipher: FieldCipher, preferences: Preferences
) -> Profile:
    subjects = _grouped(_rows(conn, "subject_row", user_id, "position"), "education_id")
    educations = []
    for row in _rows(conn, "education_record", user_id, "level"):
        own = subjects.get(row["id"], [])
        computed = None
        if row["level"] != "bachelor":
            computed = _calc(
                marks.percentage(
                    [
                        marks.Subject(
                            s["name"], s["marks"], s["maximum"], s["grade"], s["counts"]
                        )
                        for s in own
                    ],
                    row["percentage_rule"],
                    row["best_n"],
                    row["printed_percentage"],
                )
            )
        educations.append(EducationOut(**row, subjects=own, percentage=computed))

    scale_row = conn.execute(
        "select entries from app.grading_scale where user_id = %s", [user_id]
    ).fetchone()
    grades = scale_row["entries"] if scale_row else []
    scale = {g["grade"]: marks.Decimal(g["points"]) for g in grades}

    courses = _grouped(_rows(conn, "academic_course", user_id, "position"), "semester_id")
    semesters, calculated = [], []
    for row in _rows(conn, "semester", user_id, "number"):
        own = courses.get(row["id"], [])
        semester = marks.Semester(
            row["number"],
            [
                marks.Course(
                    c["name"], c["code"], c["grade"], c["credits"], c["grade_points"]
                )
                for c in own
            ],
            row["printed_gpa"],
        )
        calculated.append(semester)
        gpa = _calc(marks.semester_gpa(semester, scale))
        semesters.append(SemesterOut(**row, courses=own, gpa=gpa))
    bachelor = next((e for e in educations if e.level == "bachelor"), None)
    method = marks.average_cgpa if preferences.cgpa_method == "average" else marks.cgpa
    cgpa = _calc(method(calculated, scale, bachelor.printed_cgpa if bachelor else None))

    today = clock.today()
    tests = [
        TestOut(**row, expired=bool(row["expiry_date"] and row["expiry_date"] < today))
        for row in _rows(conn, "test_record", user_id, "name, test_date desc nulls last")
    ]
    aps_row = conn.execute("select * from app.aps_record where user_id = %s", [user_id]).fetchone()
    experiences = [
        ExperienceOut(**row)
        for row in _rows(conn, "experience_project", user_id, "start_date desc nulls last, title")
    ]

    personal = read_personal(conn, user_id, cipher)
    profile = Profile(
        personal=personal,
        passport=passport_status(personal.passport_expiry_date, preferences, today),
        educations=educations,
        semesters=semesters,
        cgpa=cgpa,
        grading_scale=grades,
        tests=tests,
        aps=Aps(**aps_row) if aps_row else Aps(),
        experiences=experiences,
        provenance=provenance.load(conn, user_id),
        documents=list_documents(conn, user_id),
        sections=[],
        uploads=[],
    )
    _scope(profile, preferences.country)
    profile.uploads = upload_slots(profile, preferences.country)
    split = bool(conn.execute(
        "select 1 from app.syllabus_section where user_id = %s limit 1", [user_id]
    ).fetchone())
    profile.sections = section_status(profile, preferences, split)
    return profile


def _scope(profile: Profile, country: str) -> None:
    """Leave out what belongs only to the other country. It stays stored."""
    hidden = {t.id for t in profile.tests if not countries.test_visible(t.name, country)}
    hidden_slots = {f"test:{i}" for i in hidden}
    profile.tests = [t for t in profile.tests if t.id not in hidden]
    if not countries.section_visible("aps", country):
        profile.aps = Aps()
    profile.documents = [
        d for d in profile.documents
        if countries.slot_visible(d.slot, country) and d.slot not in hidden_slots
    ]
    profile.provenance = [
        p for p in profile.provenance
        if p.record_id not in hidden
        and not (p.record_type == "aps" and not countries.section_visible("aps", country))
    ]


def _current(documents: list[Document]) -> set[str]:
    return {d.slot for d in documents if not d.superseded}


def upload_slots(profile: Profile, country: str = "us") -> list[UploadSlot]:
    """What could be uploaded for what has been entered, and whether it has been."""
    have = _current(profile.documents)
    bachelor = next((e for e in profile.educations if e.level == "bachelor"), None)
    count = max(
        [(bachelor.total_semesters or 0) if bachelor else 0]
        + [s.number for s in profile.semesters]
    )
    wanted = [("school10", "10th marksheet"), ("school12", "12th marksheet")]
    wanted += [(f"semester:{n}", f"Semester {n} marksheet") for n in range(1, count + 1)]
    for test in profile.tests:
        when = f" ({test.test_date:%b %Y})" if test.test_date else ""
        wanted.append((f"test:{test.id}", f"{test.name} score report{when}"))
    wanted += [
        ("syllabus", "Syllabus"),
        ("aps", "APS certificate"),
        ("sop", "Statement of purpose"),
        ("lor", "Recommendation letters"),
    ]
    # A file that is there counts even before its number is typed.
    if profile.personal.passport_number or "passport" in have:
        wanted.append(("passport", "Passport"))
    return [
        UploadSlot(slot=slot, label=label, uploaded=slot in have)
        for slot, label in wanted
        if countries.slot_visible(slot, country)
    ]


def _status(complete: bool, started: bool) -> str:
    return "complete" if complete else "partial" if started else "empty"


def section_status(profile: Profile, preferences: Preferences, split: bool = False) -> list[SectionStatus]:
    have = _current(profile.documents)
    levels = {e.level: e for e in profile.educations}
    personal = profile.personal
    kinds = {e.kind for e in profile.experiences}

    def school(level: str) -> str:
        record = levels.get(level)
        result = record and (record.percentage.value is not None or record.printed_percentage)
        complete = bool(result and (record.board or record.institution))
        return _status(complete, record is not None or level in have)

    bachelor = levels.get("bachelor")
    semesters_done = bool(
        bachelor
        and bachelor.total_semesters == len(profile.semesters)
        and profile.cgpa.value is not None
    )
    sections = [
        ("personal", "Personal details", _status(
            bool(personal.legal_name and personal.date_of_birth and personal.nationality),
            any(v is not None for v in personal.model_dump().values()),
        )),
        ("school10", "10th standard", school("school10")),
        ("school12", "12th standard", school("school12")),
        ("bachelor", "Bachelor's", _status(semesters_done, bool(bachelor or profile.semesters))),
        ("syllabus", "Syllabus", _status(split, "syllabus" in have)),
        ("tests", "Tests", _status(bool(profile.tests), False)),
        ("aps", "APS", _status(
            profile.aps.status == "received" or "aps" in have, profile.aps.status == "applied"
        )),
        ("letters", "SOP and LOR", _status(
            {"sop", "lor"} <= have, bool({"sop", "lor"} & have)
        )),
        ("experience", "Experience", _status("experience" in kinds, False)),
        ("projects", "Projects", _status("project" in kinds, False)),
        ("preferences", "Preferences", _status(
            bool(preferences.study_field and preferences.budget_amount
                 and preferences.intake.get(preferences.country)),
            bool(preferences.study_field or preferences.budget_amount),
        )),
    ]
    return [
        SectionStatus(key=k, label=label, status=s)
        for k, label, s in sections
        if countries.section_visible(k, preferences.country)
    ]
