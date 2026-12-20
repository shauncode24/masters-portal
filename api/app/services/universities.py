"""Universities, programmes, requirements, applications and offers."""

from datetime import date, timedelta
from decimal import Decimal
from uuid import UUID

from .. import clock, countries
from ..db import Conn
from ..errors import api_error
from ..schemas import Preferences
from ..schemas_planner import (
    ApplicationIn, CostEstimate, CostLine, DocumentItemIn, DocumentItemOut, FitItemIn, FitItemOut,
    FundingIn, FundingOut, HistoryOut, KeyDate, OfferIn, OfferOut, ProgrammeDetail, ProgrammeIn,
    ProgrammeRow, RecommenderIn, RecommenderOut, RequirementIn, RequirementOut, STAGES, UniversityOut,
)
from ..pipeline import areas as area_rules
from . import account, activity, eligibility, fees, readiness, tasks
from . import bin as bin_
from .eligibility import Facts
from .finance import cost_estimate
from .profile import insert_row, update_row
from .rates import RateTable

PROGRAMME_FIELDS = (
    "name", "degree", "discipline", "specialization", "duration_months", "language",
    "intake_term", "intake_year", "tuition_amount", "tuition_currency", "tuition_period",
    "fees_note", "route", "opens_on", "deadline", "official_url", "notes", "recheck",
    "department", "credits", "credit_unit", "min_gpa", "gpa_scale", "pass_grade", "grade_note",
    "background_note", "gre_policy", "gmat_policy", "test_note", "aps_required",
    "work_experience_months", "work_experience_note", "document_deadline", "lor_deadline",
    "test_score_deadline", "scholarship_deadline", "decision_date", "semester_contribution",
    "living_cost_monthly", "funds_proof_amount", "funds_note", "thesis_requirement", "thesis_note",
    "internship_option", "internship_note", "fit_note",
)
# Fields that may be cleared with an empty value; the rest keep their stored value when left empty.
KEEP_WHEN_EMPTY = ("name", "tuition_currency", "tuition_period", "route", "recheck", "credit_unit")
APPLICATION_FIELDS = (
    "portal_name", "portal_url", "portal_username", "fee_amount", "fee_currency", "fee_status",
    "fee_paid_on", "submitted_on", "reference", "notes",
)
# The programme form also edits these application fields.
FORM_APPLICATION_FIELDS = tuple(f for f in APPLICATION_FIELDS if f != "notes")
KEEP_APPLICATION = ("fee_currency", "fee_status")

# Documents most applications ask for, by country. Added only when asked.
STANDARD_DOCUMENTS = {
    "us": [("sop", "Statement of purpose"), ("cv", "CV / resume"), ("transcripts", "Transcripts"),
           ("degree_certificate", "Degree certificate"), ("lor", "Recommendation letters"),
           ("language_scores", "English test scores"), ("passport", "Passport")],
    "de": [("cv", "CV"), ("motivation_letter", "Motivation letter"), ("transcripts", "Transcripts"),
           ("degree_certificate", "Degree certificate"), ("language_scores", "Language test scores"),
           ("aps", "APS certificate"), ("passport", "Passport"), ("lor", "Recommendation letters")],
}
# The profile file that satisfies each kind of checklist item. Others have no file in the profile.
KIND_SLOT = {
    "sop": "sop", "lor": "lor", "transcripts": "transcripts", "passport": "passport", "aps": "aps",
    "school10": "school10", "school12": "school12", "syllabus": "syllabus",
    "language_scores": "language_tests",
}
# Statuses after which a deadline no longer needs action.
SETTLED = ("submitted", "under_review", "decision", "enrolled", "archived")

_missing_programme = api_error(404, "programme_not_found", "That programme no longer exists.")


# Reading ------------------------------------------------------------------------------

_SELECT = """
select p.*, u.name as university_name, u.country, u.city, u.website, u.logo_url, u.ranking,
       a.id as application_id, a.status, a.portal_name, a.portal_url, a.portal_username,
       a.fee_amount, a.fee_currency, a.fee_status, a.fee_paid_on,
       a.submitted_on, a.reference, a.notes as application_notes
from app.programme p
join app.university u on u.id = p.university_id
join app.application a on a.programme_id = p.id
where p.user_id = %s
"""


def _requirements(conn: Conn, user_id: UUID, programme_ids: list[UUID]) -> dict[UUID, list[dict]]:
    by_programme: dict[UUID, list[dict]] = {pid: [] for pid in programme_ids}
    rows = conn.execute(
        "select * from app.programme_requirement where user_id = %s and programme_id = any(%s) "
        "order by position, created_at",
        [user_id, programme_ids],
    ).fetchall()
    for row in rows:
        by_programme[row["programme_id"]].append(row)
    return by_programme


def _progress(conn: Conn, user_id: UUID, application_ids: list[UUID]) -> dict[UUID, dict]:
    """Checklist, recommender and outcome figures for each application."""
    out = {
        a: {"documents_done": 0, "documents_total": 0, "recommenders_done": 0, "recommenders_total": 0, "outcome": None}
        for a in application_ids
    }
    for r in conn.execute(
        "select application_id, count(*) filter (where required) as total, "
        "count(*) filter (where required and status = 'final') as done "
        "from app.application_document where user_id = %s and application_id = any(%s) group by 1",
        [user_id, application_ids],
    ).fetchall():
        out[r["application_id"]].update(documents_total=r["total"], documents_done=r["done"])
    for r in conn.execute(
        "select application_id, count(*) filter (where status <> 'declined') as total, "
        "count(*) filter (where status = 'submitted') as done "
        "from app.recommender where user_id = %s and application_id = any(%s) group by 1",
        [user_id, application_ids],
    ).fetchall():
        out[r["application_id"]].update(recommenders_total=r["total"], recommenders_done=r["done"])
    for r in conn.execute(
        "select distinct on (application_id) application_id, decision from app.offer "
        "where user_id = %s and application_id = any(%s) order by application_id, created_at desc",
        [user_id, application_ids],
    ).fetchall():
        out[r["application_id"]]["outcome"] = r["decision"]
    return out


def _documents(conn: Conn, user_id: UUID, application_ids: list[UUID]) -> dict[UUID, list[dict]]:
    out: dict[UUID, list[dict]] = {a: [] for a in application_ids}
    for row in conn.execute(
        "select d.*, f.title as document_title from app.application_document d "
        "left join app.document f on f.id = d.document_id and f.user_id = d.user_id "
        "where d.user_id = %s and d.application_id = any(%s) order by d.position, d.created_at",
        [user_id, application_ids],
    ).fetchall():
        out[row["application_id"]].append(row)
    return out


def _blocked(conn: Conn, user_id: UUID) -> set[UUID]:
    """Applications with an open task that still waits on another."""
    return {r["application_id"] for r in conn.execute(
        "select distinct t.application_id from app.task t "
        "join app.task_dependency d on d.task_id = t.id join app.task w on w.id = d.depends_on_id "
        "where t.user_id = %s and not t.done and not w.done", [user_id],
    ).fetchall()}


def _row(
    r: dict, requirements: list[dict], items: list[dict], facts: Facts, today: date, progress: dict, blocked: bool
) -> ProgrammeRow:
    lines, _ = readiness.evaluate(r, requirements, items, facts, today)
    warned, intake_match = readiness.warnings(r, facts)
    checks = eligibility.missing_documents(requirements, facts) + eligibility.checklist_missing(items, facts)
    return ProgrammeRow(
        ready=readiness.is_ready(items, progress, blocked, lines, checks),
        **{k: r[k] for k in ProgrammeRow.model_fields if k in r and k not in (
            "university", "eligibility", "days_left", "fit", "warnings", "intake_match", "field_match", "ready")},
        **progress,
        fit=readiness.profile_fit(lines), warnings=warned, intake_match=intake_match,
        field_match=readiness.field_match(r, facts),
        university=UniversityOut(id=r["university_id"], name=r["university_name"], country=r["country"], city=r["city"], website=r["website"], logo_url=r["logo_url"], ranking=r["ranking"]),
        days_left=(r["deadline"] - today).days if r["deadline"] else None,
        eligibility=eligibility.tally([verdict for _, verdict in lines]),
    )


def list_programmes(
    conn: Conn, user_id: UUID, facts: Facts, today: date, country: str | None
) -> tuple[list[ProgrammeRow], int]:
    rows = conn.execute(
        _SELECT + " and (%s::text is null or u.country = %s) order by p.deadline nulls last, p.name",
        [user_id, country, country],
    ).fetchall()
    reqs = _requirements(conn, user_id, [r["id"] for r in rows])
    ids = [r["application_id"] for r in rows]
    progress = _progress(conn, user_id, ids)
    items = _documents(conn, user_id, ids)
    blocked = _blocked(conn, user_id)
    out = [
        _row(r, reqs[r["id"]], items[r["application_id"]], facts, today, progress[r["application_id"]],
             r["application_id"] in blocked)
        for r in rows
    ]
    return out, sum(1 for p in out if not p.accepted)


def _children(conn: Conn, user_id: UUID, table: str, parent: str, parent_id: UUID, order: str) -> list[dict]:
    return conn.execute(
        f"select * from app.{table} where user_id = %s and {parent}_id = %s order by {order}",  # noqa: S608
        [user_id, parent_id],
    ).fetchall()


_KEY_DATES = (
    ("deadline", "Application deadline"), ("document_deadline", "Documents due"),
    ("lor_deadline", "Recommendation letters due"), ("test_score_deadline", "Test scores due"),
    ("scholarship_deadline", "Scholarship deadline"), ("decision_date", "Decision expected"),
)


def key_dates(r: dict, funding: list[dict], today: date) -> list[KeyDate]:
    items = [(k, label, r[k]) for k, label in _KEY_DATES if r[k]]
    items += [(f"funding:{f['id']}", f"{f['name']} deadline", f["deadline"]) for f in funding if f["deadline"]]
    return [KeyDate(key=k, label=label, date=d, days_left=(d - today).days) for k, label, d in sorted(items, key=lambda i: i[2])]


def _recommenders(conn: Conn, user_id: UUID, application_id: UUID) -> list[dict]:
    rows = conn.execute(
        "select r.*, f.name, f.role, f.email, d.title as document_title "
        "from app.recommender r join app.referee f on f.id = r.referee_id and f.user_id = r.user_id "
        "left join app.document d on d.id = r.document_id and d.user_id = r.user_id "
        "where r.user_id = %s and r.application_id = %s order by r.created_at",
        [user_id, application_id],
    ).fetchall()
    for row in rows:
        asked = row["requested_on"]
        row["follow_up_on"] = (
            asked + timedelta(days=countries.FOLLOW_UP_DAYS)
            if row["status"] == "requested" and asked else None
        )
    return rows


recommenders_of = _recommenders


def _fit_items(conn: Conn, user_id: UUID, programme_id: UUID) -> list[dict]:
    return conn.execute(
        "select i.*, nullif(concat_ws(' ', c.code, c.name), '') as course_label, s.title as section_title "
        "from app.fit_item i "
        "left join app.academic_course c on c.id = i.course_id and c.user_id = i.user_id "
        "left join app.syllabus_section s on s.id = i.section_id and s.user_id = i.user_id "
        "where i.user_id = %s and i.programme_id = %s order by i.kind, i.created_at",
        [user_id, programme_id],
    ).fetchall()


def get_detail(
    conn: Conn, user_id: UUID, programme_id: UUID, facts: Facts, today: date, prefs: Preferences
) -> ProgrammeDetail:
    r = conn.execute(_SELECT + " and p.id = %s", [user_id, programme_id]).fetchone()
    if not r:
        raise _missing_programme
    if r["country"] != facts.country:
        raise countries.wrong_country(r["country"])
    application_id = r["application_id"]
    requirements = _requirements(conn, user_id, [programme_id])[programme_id]
    progress = _progress(conn, user_id, [application_id])[application_id]
    items = _documents(conn, user_id, [application_id])[application_id]
    row = _row(r, requirements, items, facts, today, progress, application_id in _blocked(conn, user_id))
    deadline = r["test_score_deadline"] or r["deadline"]
    next_actions = readiness.next_actions(r, requirements, items, recommenders_of(conn, user_id, application_id), facts, today)
    evaluated = []
    for q in requirements:
        verdict, message = eligibility.evaluate(q, facts, today, r["recheck"], deadline)
        evaluated.append(RequirementOut(**{k: q[k] for k in RequirementOut.model_fields if k in q and k not in ("verdict", "message")}, verdict=verdict, message=message))
    checks = eligibility.missing_documents(requirements, facts) + eligibility.checklist_missing(items, facts)
    history = [
        HistoryOut(**h)
        for h in conn.execute(
            "select id, from_status, to_status, note, created_at from app.status_history "
            "where application_id = %s order by created_at desc, id",
            [application_id],
        ).fetchall()
    ]
    offers = [
        OfferOut(**o)
        for o in conn.execute(
            "select * from app.offer where application_id = %s order by created_at", [application_id]
        ).fetchall()
    ]
    task_list = tasks.list_tasks(conn, user_id, application_id=application_id, with_evidence=True)
    recommenders = _recommenders(conn, user_id, application_id)
    funding = _children(conn, user_id, "funding", "programme", programme_id, "created_at")
    fit = _fit_items(conn, user_id, programme_id)
    grade, how = eligibility.converted_grade(r, facts) if r["min_gpa"] is not None and r["gpa_scale"] else (None, None)
    if r["country"] == "de" and r["pass_grade"] is not None and not (r["gpa_scale"] == "de" and grade is not None):
        # Germany asks for the German grade even when the minimum is written another way.
        r_de = {**r, "gpa_scale": "de"}
        grade, how = eligibility.converted_grade(r_de, facts)
    extra = {
        k: r[k] for k in ProgrammeDetail.model_fields
        if k in r and k not in ProgrammeRow.model_fields and k not in (
            "requirements", "checks", "history", "offers", "tasks", "ready", "admission_checks",
            "documents", "recommenders", "funding", "fit_items", "cost", "key_dates",
            "grade_converted", "grade_how", "application_notes", "next_actions")
    }
    return ProgrammeDetail(
        **row.model_dump(), **extra,
        application_notes=r["application_notes"], requirements=evaluated, checks=checks,
        history=history, offers=offers, tasks=task_list,
        admission_checks=eligibility.admission_checks(r, facts, items, requirements),
        next_actions=next_actions,
        grade_converted=grade, grade_how=how,
        documents=[
            _document_out(d, facts)
            for d in items
        ],
        recommenders=[RecommenderOut(**d) for d in recommenders],
        funding=[FundingOut(**d) for d in funding],
        fit_items=[FitItemOut(**d) for d in fit],
        cost=cost_estimate(conn, user_id, r, funding, prefs),
        key_dates=key_dates(r, funding, today),
    )


def _document_out(d: dict, facts: Facts) -> DocumentItemOut:
    slot = d["profile_slot"]
    have = eligibility.has_slot(slot, facts) if slot else None
    # A statement or letter is written for one application, so the profile's copy does not count.
    shared = bool(slot) and slot not in ("sop", "lor")
    available = d["document_id"] is not None or (shared and bool(have))
    attention = "No file selected" if not available and d["status"] != "not_started" else None
    if slot == "aps" and facts.aps_received and "aps" not in facts.uploaded and d["document_id"] is None:
        attention = "Marked received in your profile: upload the certificate to finish this."
    return DocumentItemOut(
        **d, have=have, file="available" if available else "missing",
        source="profile" if shared else "programme", attention=attention,
    )


# Writing ------------------------------------------------------------------------------


def _university(conn: Conn, user_id: UUID, data: ProgrammeIn) -> UUID:
    if not data.university_name or not data.country:
        raise api_error(422, "university_required", "Give the university and its country.")
    found = conn.execute(
        "select id from app.university where user_id = %s and country = %s and lower(name) = lower(%s)",
        [user_id, data.country, data.university_name],
    ).fetchone()
    if found:
        values = {k: v for k, v in (("city", data.city), ("website", data.website), ("logo_url", data.logo_url), ("ranking", data.ranking)) if v}
        update_row(conn, "university", found["id"], user_id, values)
        return found["id"]
    row = insert_row(
        conn, "university",
        {"user_id": user_id, "name": data.university_name, "country": data.country, "city": data.city,
         "website": data.website, "logo_url": data.logo_url, "ranking": data.ranking},
    )
    return row["id"]


def _inherit_portal(conn: Conn, user_id: UUID, university_id: UUID, extra: dict) -> dict:
    """A new application at a university already in the list starts from the portal used there."""
    if not extra.get("portal_name") and not extra.get("portal_url"):
        same = conn.execute(
            "select a.portal_name, a.portal_url, a.portal_username from app.application a "
            "join app.programme p on p.id = a.programme_id "
            "where a.user_id = %s and p.university_id = %s and a.portal_name is not null "
            "order by a.created_at desc limit 1",
            [user_id, university_id],
        ).fetchone()
        if same:
            for k, v in same.items():
                if v and not extra.get(k):
                    extra[k] = v
    if extra.get("portal_name") and not extra.get("portal_username"):
        known = conn.execute(
            "select portal_username from app.application where user_id = %s and portal_name = %s "
            "and portal_username is not null order by created_at desc limit 1",
            [user_id, extra["portal_name"]],
        ).fetchone()
        if known:
            extra["portal_username"] = known["portal_username"]
    return extra


def _check_dates(opens: date | None, deadline: date | None) -> None:
    if opens and deadline and deadline < opens:
        raise api_error(422, "bad_dates", "The application deadline is before the day applications open.")


def create_programme(conn: Conn, user_id: UUID, data: ProgrammeIn) -> UUID:
    if not data.name:
        raise api_error(422, "programme_required", "Give the programme a name.")
    countries.require(data.country, account.active_country(conn, user_id), "add a programme there")
    _check_dates(data.opens_on, data.deadline)
    if data.university_name and conn.execute(
        "select 1 from app.programme p join app.university u on u.id = p.university_id "
        "where p.user_id = %s and u.country = %s and lower(u.name) = lower(%s) and lower(p.name) = lower(%s) "
        "and p.intake_term is not distinct from %s and p.intake_year is not distinct from %s",
        [user_id, data.country, data.university_name, data.name, data.intake_term, data.intake_year],
    ).fetchone():
        raise api_error(409, "programme_exists", "That programme is already in your list for the same intake.")
    values = {"user_id": user_id, "university_id": _university(conn, user_id, data)}
    values.update({f: getattr(data, f) for f in PROGRAMME_FIELDS if getattr(data, f) is not None})
    row = insert_row(conn, "programme", values)
    extra = {
        f: getattr(data, f) for f in FORM_APPLICATION_FIELDS
        if getattr(data, f) is not None
    }
    extra = _inherit_portal(conn, user_id, values["university_id"], extra)
    app = insert_row(conn, "application", {"user_id": user_id, "programme_id": row["id"], "status": data.status or "interested", **extra})
    insert_row(conn, "status_history", {"user_id": user_id, "application_id": app["id"], "to_status": app["status"]})
    if data.exams:
        _save_exams(conn, user_id, row["id"], data.exams)
    return row["id"]


def update_programme(conn: Conn, user_id: UUID, programme_id: UUID, data: ProgrammeIn, fx=None, facts: Facts | None = None) -> None:
    found = conn.execute(
        "select p.university_id, p.opens_on, p.deadline, a.id as application_id, a.status from app.programme p "
        "join app.application a on a.programme_id = p.id where p.id = %s and p.user_id = %s",
        [programme_id, user_id],
    ).fetchone()
    if not found:
        raise _missing_programme
    current_country = conn.execute(
        "select u.country from app.university u where u.id = %s", [found["university_id"]]
    ).fetchone()["country"]
    if data.country and data.country != current_country:
        raise api_error(409, "use_move", "Use \"Move to the other country\" to change a programme's country.")
    changed = data.model_fields_set
    _check_dates(
        data.opens_on if "opens_on" in changed else found["opens_on"],
        data.deadline if "deadline" in changed else found["deadline"],
    )
    values = {}
    for f in PROGRAMME_FIELDS:
        if f in changed:
            value = getattr(data, f)
            if value is None and f in KEEP_WHEN_EMPTY:
                continue
            values[f] = value
    if data.university_name:
        data = data.model_copy(update={"country": current_country})
        values["university_id"] = _university(conn, user_id, data)
    # An emptied box removes the ranking; a new programme leaving it blank does not.
    if "ranking" in changed and data.ranking is None:
        update_row(
            conn, "university", values.get("university_id", found["university_id"]), user_id, {"ranking": None}
        )
    update_row(conn, "programme", programme_id, user_id, values)
    if data.exams is not None:
        _save_exams(conn, user_id, programme_id, data.exams)
    application_values = {
        f: getattr(data, f) for f in FORM_APPLICATION_FIELDS
        if f in changed and not (getattr(data, f) is None and f in KEEP_APPLICATION)
    }
    if application_values:
        update_row(conn, "application", found["application_id"], user_id, application_values)
        if fx is not None and any(f in application_values for f in FEE_FIELDS):
            fees.push(conn, user_id, found["application_id"], fx)
    if data.status and data.status != found["status"]:
        _check_ready(conn, user_id, found["application_id"], data.status, data.confirm_submit, facts)
        change_status(conn, user_id, found["application_id"], data.status, None)
    _drop_empty_university(conn, user_id, found["university_id"])


def delete_programme(conn: Conn, user_id: UUID, programme_id: UUID) -> None:
    bin_.keep_programme(conn, user_id, programme_id)
    # An unpaid fee was only there for this application; a paid one is money really spent.
    conn.execute(
        "delete from app.expense e using app.application a where a.programme_id = %s and a.user_id = %s "
        "and e.application_id = a.id and e.user_id = a.user_id and e.category = 'application_fee' "
        "and e.status <> 'paid'", [programme_id, user_id],
    )
    gone = conn.execute(
        "delete from app.programme where id = %s and user_id = %s returning university_id", [programme_id, user_id]
    ).fetchone()
    if not gone:
        raise _missing_programme
    _drop_empty_university(conn, user_id, gone["university_id"])


def _drop_empty_university(conn: Conn, user_id: UUID, university_id: UUID) -> None:
    """A university with no programmes left has nothing to show."""
    conn.execute(
        "delete from app.university u where u.id = %s and u.user_id = %s "
        "and not exists (select 1 from app.programme p where p.university_id = u.id)",
        [university_id, user_id],
    )


def accept_programme(conn: Conn, user_id: UUID, programme_id: UUID) -> None:
    if not conn.execute(
        "update app.programme set accepted = true where id = %s and user_id = %s returning id",
        [programme_id, user_id],
    ).fetchone():
        raise _missing_programme


# Requirements -------------------------------------------------------------------------

_REQ_FIELDS = ("confirmed_on", "kind", "label", "test_name", "min_value", "document_slot", "subject_area", "waived",
               "source_url", "source_kind", "verified_on", "evidence", "section_min", "validity_months")


def _exam_label(name: str, overall) -> str:
    return f"{name} {float(overall):g}" if overall is not None else f"{name} score"


def _save_exams(conn: Conn, user_id: UUID, programme_id: UUID, exams: list) -> None:
    """Makes the programme's test requirements match the form. What the form does not show is kept."""
    old = {
        r["id"]: r for r in conn.execute(
            "select * from app.programme_requirement where programme_id = %s and user_id = %s and kind = 'test'",
            [programme_id, user_id],
        ).fetchall()
    }
    kept = set()
    for exam in exams:
        name = exam.test_name.strip()
        mins = {part: float(v) for part, v in exam.section_mins.items()}
        row = old.get(exam.id)
        if row is None:
            position = conn.execute(
                "select coalesce(max(position) + 1, 0) as n from app.programme_requirement where programme_id = %s",
                [programme_id],
            ).fetchone()["n"]
            insert_row(conn, "programme_requirement", {
                "user_id": user_id, "programme_id": programme_id, "position": position, "kind": "test",
                "label": _exam_label(name, exam.min_value), "test_name": name, "min_value": exam.min_value,
                "section_mins": mins, "verified_on": clock.today(),
            })
            continue
        kept.add(row["id"])
        if (row["test_name"], row["min_value"], row["section_mins"] or {}) == (name, exam.min_value, mins):
            continue
        values = {"test_name": name, "min_value": exam.min_value, "section_mins": mins, "verified_on": clock.today()}
        # A label typed by the owner stays; one made here follows the figures.
        if row["label"] == _exam_label(row["test_name"], row["min_value"]):
            values["label"] = _exam_label(name, exam.min_value)
        update_row(conn, "programme_requirement", row["id"], user_id, values)
    for gone in old.keys() - kept:
        conn.execute("delete from app.programme_requirement where id = %s and user_id = %s", [gone, user_id])


def _requirement_values(data: RequirementIn, creating: bool) -> dict:
    changed = data.model_fields_set
    values = {f: getattr(data, f) for f in _REQ_FIELDS if f in changed}
    if values.get("document_slot") and values["document_slot"] not in eligibility.DOCUMENT_SLOTS:
        raise api_error(422, "bad_document", "Choose one of the listed documents.")
    if values.get("subject_area") and values["subject_area"] not in area_rules.LABELS:
        raise api_error(422, "bad_area", "Choose one of the listed subject areas.")
    for required in ("kind", "label", "waived", "source_kind"):
        if required in values and values[required] is None:
            if creating:
                del values[required]
            else:
                raise api_error(422, "requirement_incomplete", f"{required.replace('_', ' ').capitalize()} cannot be empty.")
    return values


def add_requirement(conn: Conn, user_id: UUID, programme_id: UUID, data: RequirementIn) -> None:
    if not conn.execute("select 1 from app.programme where id = %s and user_id = %s", [programme_id, user_id]).fetchone():
        raise _missing_programme
    values = _requirement_values(data, True)
    if "kind" not in values or "label" not in values:
        raise api_error(422, "requirement_incomplete", "A requirement needs a kind and a label.")
    if values["kind"] == "document":
        raise api_error(422, "use_checklist", "Add documents to the application's checklist instead.")
    # Checked today, unless the person says otherwise.
    values.setdefault("verified_on", clock.today())
    position = conn.execute(
        "select coalesce(max(position) + 1, 0) as n from app.programme_requirement where programme_id = %s", [programme_id]
    ).fetchone()["n"]
    insert_row(conn, "programme_requirement", {"user_id": user_id, "programme_id": programme_id, "position": position, **values})


def update_requirement(conn: Conn, user_id: UUID, requirement_id: UUID, data: RequirementIn) -> UUID:
    row = conn.execute("select programme_id from app.programme_requirement where id = %s and user_id = %s", [requirement_id, user_id]).fetchone()
    if not row:
        raise api_error(404, "requirement_not_found", "That requirement no longer exists.")
    update_row(conn, "programme_requirement", requirement_id, user_id, _requirement_values(data, False))
    return row["programme_id"]


def delete_requirement(conn: Conn, user_id: UUID, requirement_id: UUID) -> UUID:
    row = conn.execute("delete from app.programme_requirement where id = %s and user_id = %s returning programme_id", [requirement_id, user_id]).fetchone()
    if not row:
        raise api_error(404, "requirement_not_found", "That requirement no longer exists.")
    return row["programme_id"]


# Applications and offers --------------------------------------------------------------


def _application(conn: Conn, user_id: UUID, application_id: UUID) -> dict:
    row = conn.execute(
        "select a.*, p.deadline, p.name as programme_name, u.name as university_name "
        "from app.application a join app.programme p on p.id = a.programme_id "
        "join app.university u on u.id = p.university_id where a.id = %s and a.user_id = %s",
        [application_id, user_id],
    ).fetchone()
    if not row:
        raise api_error(404, "application_not_found", "That application no longer exists.")
    return row


def _check_ready(
    conn: Conn, user_id: UUID, application_id: UUID, status: str, confirmed: bool | None, facts: Facts | None
) -> None:
    """Saying an application has been sent, with things still open, takes a second yes."""
    if confirmed or status not in ("submitted", "under_review"):
        return
    if _application(conn, user_id, application_id)["status"] in SETTLED:
        return
    items = conn.execute(
        "select label, status from app.application_document where application_id = %s and user_id = %s "
        "and required order by position", [application_id, user_id],
    ).fetchall()
    open_ = [i["label"] for i in items if i["status"] != "final"]
    letters = conn.execute(
        "select count(*) as n from app.recommender where application_id = %s and user_id = %s "
        "and status not in ('submitted', 'declined')", [application_id, user_id],
    ).fetchone()["n"]
    problems = []
    if facts:
        r = conn.execute(_SELECT + " and a.id = %s", [user_id, application_id]).fetchone()
        requirements = _requirements(conn, user_id, [r["id"]])[r["id"]]
        lines, _ = readiness.evaluate(r, requirements, _documents(conn, user_id, [application_id])[application_id], facts, clock.today())
        if failed := readiness.unmet(lines):
            problems.append("Not met: " + ", ".join(failed) + ".")
    if not items:
        problems.append("The document checklist is empty.")
    elif open_:
        problems.append("Not final yet: " + ", ".join(open_) + ".")
    if letters:
        problems.append(f"{letters} recommendation letter{'s are' if letters != 1 else ' is'} not in.")
    if problems:
        raise api_error(409, "not_ready", " ".join(problems))


def change_status(conn: Conn, user_id: UUID, application_id: UUID, status: str, note: str | None) -> None:
    if status not in STAGES:
        raise api_error(422, "bad_status", "That stage does not exist.")
    current = _application(conn, user_id, application_id)
    if current["status"] == status:
        return
    update_row(conn, "application", application_id, user_id, {"status": status})
    insert_row(conn, "status_history", {"user_id": user_id, "application_id": application_id, "from_status": current["status"], "to_status": status, "note": note})
    if status == "submitted" and not current["submitted_on"]:
        update_row(conn, "application", application_id, user_id, {"submitted_on": clock.today()})
    if status in SETTLED and status != "archived":
        # Sent: the checklist follows, and the deadline and fee tasks close themselves.
        moved = conn.execute(
            "update app.application_document set submission = 'submitted', status_source = 'auto' "
            "where application_id = %s and user_id = %s and required and status = 'final' "
            "and submission = 'not_submitted' "
            "returning id",
            [application_id, user_id],
        ).rowcount
        if moved:
            activity.log(conn, user_id, "auto.checklist_submitted", {
                "message": f"Marked {moved} checklist item{'s' if moved != 1 else ''} as submitted for "
                           f"{current['university_name']} · {current['programme_name']}.",
                "programme_id": str(current["programme_id"]),
            })


FEE_FIELDS = ("fee_amount", "fee_currency", "fee_status", "fee_paid_on")


def update_application(
    conn: Conn, user_id: UUID, application_id: UUID, data: ApplicationIn, fx=None, facts: Facts | None = None
) -> UUID:
    current = _application(conn, user_id, application_id)
    changed = data.model_fields_set
    values = {}
    for f in APPLICATION_FIELDS:
        if f in changed:
            value = getattr(data, f)
            if value is None and f in KEEP_APPLICATION:
                continue
            values[f] = value
    update_row(conn, "application", application_id, user_id, values)
    if fx is not None and any(f in values for f in FEE_FIELDS):
        fees.push(conn, user_id, application_id, fx)
    if data.status:
        _check_ready(conn, user_id, application_id, data.status, data.confirm_submit, facts)
        change_status(conn, user_id, application_id, data.status, data.status_note)
    return current["programme_id"]


def add_offer(conn: Conn, user_id: UUID, application_id: UUID, data: OfferIn) -> UUID:
    current = _application(conn, user_id, application_id)
    if not data.decision:
        raise api_error(422, "offer_incomplete", "Say whether it is an admission, a waitlist or a rejection.")
    values = {f: getattr(data, f) for f in ("decision", "received_on", "conditions", "response_deadline", "scholarship", "response") if getattr(data, f) is not None}
    insert_row(conn, "offer", {"user_id": user_id, "application_id": application_id, **values})
    # A decision has arrived, so the stage follows.
    if current["status"] not in ("decision", "archived"):
        change_status(conn, user_id, application_id, "decision", "Offer recorded")
    return current["programme_id"]


def update_offer(conn: Conn, user_id: UUID, offer_id: UUID, data: OfferIn) -> UUID:
    row = conn.execute("select a.programme_id from app.offer o join app.application a on a.id = o.application_id where o.id = %s and o.user_id = %s", [offer_id, user_id]).fetchone()
    if not row:
        raise api_error(404, "offer_not_found", "That offer no longer exists.")
    values = {f: getattr(data, f) for f in ("decision", "received_on", "conditions", "response_deadline", "scholarship", "response") if f in data.model_fields_set}
    for f in ("decision", "response"):
        if f in values and values[f] is None:
            del values[f]
    update_row(conn, "offer", offer_id, user_id, values)
    return row["programme_id"]


def delete_offer(conn: Conn, user_id: UUID, offer_id: UUID) -> UUID:
    row = conn.execute("select a.programme_id from app.offer o join app.application a on a.id = o.application_id where o.id = %s and o.user_id = %s", [offer_id, user_id]).fetchone()
    if not row:
        raise api_error(404, "offer_not_found", "That offer no longer exists.")
    conn.execute("delete from app.offer where id = %s and user_id = %s", [offer_id, user_id])
    return row["programme_id"]


def make_timeline(conn: Conn, user_id: UUID, application_id: UUID, today: date, full: bool) -> tuple[int, int, UUID]:
    current = _application(conn, user_id, application_id)
    if not current["deadline"]:
        raise api_error(422, "no_deadline", "Set the programme's deadline first.")
    created, skipped = tasks.make_timeline(
        conn, user_id, application_id, current["deadline"], today, full
    )
    return created, skipped, current["programme_id"]



# Checklist, recommenders, funding and fit ----------------------------------------------
#
# Four small lists with the same shape: a row belongs to an application or a programme, and
# every change answers with the programme so the page can redraw.

_CHILDREN = {
    "document": dict(table="application_document", parent="application",
                     fields=("kind", "label", "required", "status", "submission", "note", "document_id"),
                     needs=("kind", "label"), keep=("required", "status", "submission")),
    "recommender": dict(table="recommender", parent="application",
                        fields=("status", "requested_on", "due_on", "submitted_on", "note", "document_id"),
                        needs=(), keep=("status",)),
    "funding": dict(table="funding", parent="programme",
                    fields=("name", "kind", "amount", "currency", "period", "deadline", "eligibility", "url", "status", "note"),
                    needs=("name",), keep=("kind", "currency", "period", "status")),
    "fit": dict(table="fit_item", parent="programme",
                fields=("kind", "name", "detail", "url", "interest", "course_id", "section_id"),
                needs=("kind", "name"), keep=("kind",)),
}


def _new_name(conn: Conn, application_id: UUID, label: str, item_id: UUID | None = None) -> None:
    """Two rows with one name cannot be told apart."""
    if conn.execute(
        "select 1 from app.application_document where application_id = %s and lower(label) = lower(%s) "
        "and id is distinct from %s", [application_id, label.strip(), item_id],
    ).fetchone():
        raise api_error(409, "document_exists", "A document with that name is already on the list.")


def _sent_is_final(values: dict) -> None:
    """Sending a document makes it final; taking "final" back means it has not been sent."""
    if values.get("submission") not in (None, "not_submitted"):
        values["status"] = "final"
    elif values.get("status") not in (None, "final"):
        values["submission"] = "not_submitted"


def _owner_programme(conn: Conn, user_id: UUID, spec: dict, parent_id: UUID) -> UUID:
    """The programme a parent id belongs to, or 404."""
    if spec["parent"] == "application":
        row = conn.execute("select programme_id from app.application where id = %s and user_id = %s", [parent_id, user_id]).fetchone()
        if not row:
            raise api_error(404, "application_not_found", "That application no longer exists.")
        return row["programme_id"]
    if not conn.execute("select 1 from app.programme where id = %s and user_id = %s", [parent_id, user_id]).fetchone():
        raise _missing_programme
    return parent_id


def _own(conn: Conn, user_id: UUID, table: str, row_id: UUID | None, what: str) -> None:
    if row_id and not conn.execute(
        f"select 1 from app.{table} where id = %s and user_id = %s", [row_id, user_id]  # noqa: S608
    ).fetchone():
        raise api_error(404, "link_not_found", f"That {what} no longer exists.")


def _check_links(conn: Conn, user_id: UUID, kind: str, values: dict) -> None:
    _own(conn, user_id, "document", values.get("document_id"), "file")
    _own(conn, user_id, "academic_course", values.get("course_id"), "course")
    _own(conn, user_id, "syllabus_section", values.get("section_id"), "syllabus section")


def _referee(conn: Conn, user_id: UUID, data) -> UUID:
    """The person a letter is asked of: an existing one, or found or made from the name and email."""
    if data.referee_id:
        _own(conn, user_id, "referee", data.referee_id, "person")
        return data.referee_id
    if not data.name:
        raise api_error(422, "recommender_incomplete", "Name is needed.")
    found = conn.execute(
        "select id from app.referee where user_id = %s and lower(name) = lower(%s) "
        "and lower(coalesce(email, '')) = lower(%s)",
        [user_id, data.name, data.email or ""],
    ).fetchone()
    if found:
        return found["id"]
    return insert_row(conn, "referee", {"user_id": user_id, "name": data.name, "role": data.role, "email": data.email})["id"]


def add_child(conn: Conn, user_id: UUID, kind: str, parent_id: UUID, data) -> UUID:
    spec = _CHILDREN[kind]
    programme_id = _owner_programme(conn, user_id, spec, parent_id)
    values = {f: getattr(data, f) for f in spec["fields"] if getattr(data, f) is not None}
    _check_links(conn, user_id, kind, values)
    if kind == "recommender":
        values["referee_id"] = _referee(conn, user_id, data)
        if conn.execute(
            "select 1 from app.recommender where application_id = %s and referee_id = %s",
            [parent_id, values["referee_id"]],
        ).fetchone():
            raise api_error(409, "recommender_exists", "That person is already on this application.")
        if values.get("document_id") and "status" not in values:
            values["status"] = "submitted"
    for f in spec["needs"]:
        if f not in values:
            raise api_error(422, f"{kind}_incomplete", f"{f.replace('_', ' ').capitalize()} is needed.")
    if kind == "document":
        if values["kind"] != "other" and conn.execute(
            "select 1 from app.application_document where application_id = %s and kind = %s", [parent_id, values["kind"]]
        ).fetchone():
            raise api_error(409, "document_exists", "That document is already on the list.")
        _new_name(conn, parent_id, values["label"])
        _sent_is_final(values)
        values["position"] = conn.execute(
            "select coalesce(max(position) + 1, 0) as n from app.application_document where application_id = %s", [parent_id]
        ).fetchone()["n"]
        values["profile_slot"] = KIND_SLOT.get(values["kind"])
    if kind == "recommender" and values.get("status") == "submitted":
        values.setdefault("submitted_on", clock.today())
    insert_row(conn, spec["table"], {"user_id": user_id, f"{spec['parent']}_id": parent_id, **values})
    return programme_id


def _child_programme(conn: Conn, user_id: UUID, spec: dict, child_id: UUID) -> UUID:
    if spec["parent"] == "application":
        row = conn.execute(
            f"select a.programme_id from app.{spec['table']} c join app.application a on a.id = c.application_id "  # noqa: S608
            "where c.id = %s and c.user_id = %s", [child_id, user_id]).fetchone()
    else:
        row = conn.execute(f"select programme_id from app.{spec['table']} where id = %s and user_id = %s", [child_id, user_id]).fetchone()  # noqa: S608
    if not row:
        raise api_error(404, "item_not_found", "That item no longer exists.")
    return row["programme_id"]


def update_child(conn: Conn, user_id: UUID, kind: str, child_id: UUID, data) -> UUID:
    spec = _CHILDREN[kind]
    programme_id = _child_programme(conn, user_id, spec, child_id)
    values = {}
    for f in spec["fields"]:
        if f in data.model_fields_set:
            value = getattr(data, f)
            if value is None and (f in spec["keep"] or f in spec["needs"]):
                continue
            values[f] = value
    _check_links(conn, user_id, kind, values)
    if kind == "document" and "status" in values:
        # What the owner sets by hand is theirs; the app no longer moves it.
        values["status_source"] = "manual"
    if kind == "document":
        _sent_is_final(values)
        if "label" in values:
            application_id = conn.execute(
                "select application_id from app.application_document where id = %s and user_id = %s",
                [child_id, user_id],
            ).fetchone()["application_id"]
            _new_name(conn, application_id, values["label"], child_id)
    if kind == "recommender":
        row = conn.execute("select * from app.recommender where id = %s and user_id = %s", [child_id, user_id]).fetchone()
        person = {f: getattr(data, f) for f in ("name", "role", "email") if f in data.model_fields_set}
        if person.get("name") is None:
            person.pop("name", None)
        if person:
            update_row(conn, "referee", row["referee_id"], user_id, person)
        if values.get("document_id") and "status" not in values and row["status"] != "submitted":
            values["status"] = "submitted"
    # A letter that has arrived has a date; a document marked sent keeps what was typed.
    if kind == "recommender" and values.get("status") == "submitted" and "submitted_on" not in values:
        values["submitted_on"] = clock.today()
    update_row(conn, spec["table"], child_id, user_id, values)
    return programme_id


def delete_child(conn: Conn, user_id: UUID, kind: str, child_id: UUID) -> UUID:
    spec = _CHILDREN[kind]
    programme_id = _child_programme(conn, user_id, spec, child_id)
    conn.execute(f"delete from app.{spec['table']} where id = %s and user_id = %s", [child_id, user_id])  # noqa: S608
    return programme_id


def add_standard_documents(conn: Conn, user_id: UUID, application_id: UUID) -> UUID:
    spec = _CHILDREN["document"]
    programme_id = _owner_programme(conn, user_id, spec, application_id)
    country = conn.execute(
        "select u.country from app.programme p join app.university u on u.id = p.university_id where p.id = %s", [programme_id]
    ).fetchone()["country"]
    listed = conn.execute("select kind, label from app.application_document where application_id = %s", [application_id]).fetchall()
    have = {r["kind"] for r in listed}
    names = {r["label"].lower() for r in listed}
    position = conn.execute(
        "select coalesce(max(position) + 1, 0) as n from app.application_document where application_id = %s", [application_id]
    ).fetchone()["n"]
    for kind, label in STANDARD_DOCUMENTS[country]:
        if kind not in have and label.lower() not in names:
            insert_row(conn, "application_document", {
                "user_id": user_id, "application_id": application_id, "kind": kind, "label": label,
                "position": position, "profile_slot": KIND_SLOT.get(kind),
            })
            position += 1
    return programme_id
