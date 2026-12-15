"""Universities, programmes, requirements, applications and offers."""

from datetime import date
from uuid import UUID

from ..db import Conn
from ..errors import api_error
from ..schemas_planner import (
    ApplicationIn, HistoryOut, OfferIn, OfferOut, ProgrammeDetail, ProgrammeIn,
    ProgrammeRow, RequirementIn, RequirementOut, STAGES, UniversityOut,
)
from ..pipeline import areas as area_rules
from . import eligibility, tasks
from .eligibility import Facts
from .profile import insert_row, update_row

PROGRAMME_FIELDS = (
    "name", "degree", "discipline", "specialization", "duration_months", "language",
    "intake_term", "intake_year", "tuition_amount", "tuition_currency", "tuition_period",
    "fees_note", "route", "opens_on", "deadline", "official_url", "notes", "recheck",
)
APPLICATION_FIELDS = ("portal_url", "fee_amount", "fee_currency", "submitted_on", "reference", "notes")
# Statuses after which a deadline no longer needs action.
SETTLED = ("submitted", "under_review", "decision", "archived")

_missing_programme = api_error(404, "programme_not_found", "That programme no longer exists.")


# Reading ------------------------------------------------------------------------------

_SELECT = """
select p.*, u.name as university_name, u.country, u.city, u.website,
       a.id as application_id, a.status, a.portal_url, a.fee_amount, a.fee_currency,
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


def _row(r: dict, requirements: list[dict], facts: Facts, today: date) -> ProgrammeRow:
    verdicts = [
        eligibility.evaluate(q, facts, today, r["recheck"])[0] for q in requirements
    ]
    return ProgrammeRow(
        **{k: r[k] for k in ProgrammeRow.model_fields if k in r and k not in ("university", "eligibility", "days_left")},
        university=UniversityOut(id=r["university_id"], name=r["university_name"], country=r["country"], city=r["city"], website=r["website"]),
        days_left=(r["deadline"] - today).days if r["deadline"] else None,
        eligibility=eligibility.tally(verdicts),
    )


def list_programmes(
    conn: Conn, user_id: UUID, facts: Facts, today: date, country: str | None
) -> tuple[list[ProgrammeRow], int]:
    rows = conn.execute(
        _SELECT + " and (%s::text is null or u.country = %s) order by p.deadline nulls last, p.name",
        [user_id, country, country],
    ).fetchall()
    reqs = _requirements(conn, user_id, [r["id"] for r in rows])
    out = [_row(r, reqs[r["id"]], facts, today) for r in rows]
    return out, sum(1 for p in out if not p.accepted)


def get_detail(conn: Conn, user_id: UUID, programme_id: UUID, facts: Facts, today: date) -> ProgrammeDetail:
    r = conn.execute(_SELECT + " and p.id = %s", [user_id, programme_id]).fetchone()
    if not r:
        raise _missing_programme
    requirements = _requirements(conn, user_id, [programme_id])[programme_id]
    row = _row(r, requirements, facts, today)
    evaluated = []
    for q in requirements:
        verdict, message = eligibility.evaluate(q, facts, today, r["recheck"])
        evaluated.append(RequirementOut(**{k: q[k] for k in RequirementOut.model_fields if k in q and k not in ("verdict", "message")}, verdict=verdict, message=message))
    checks = eligibility.missing_documents(requirements, facts)
    history = [
        HistoryOut(**h)
        for h in conn.execute(
            "select id, from_status, to_status, note, created_at from app.status_history "
            "where application_id = %s order by created_at desc, id",
            [r["application_id"]],
        ).fetchall()
    ]
    offers = [
        OfferOut(**o)
        for o in conn.execute(
            "select * from app.offer where application_id = %s order by created_at", [r["application_id"]]
        ).fetchall()
    ]
    task_list = tasks.list_tasks(conn, user_id, application_id=r["application_id"])
    # Nothing is missing and no task still waits on another before submission.
    ready = not any(c.code in ("missing", "incomplete", "unreadable") for c in checks) and not any(
        t.blocked_by for t in task_list if not t.done
    )
    return ProgrammeDetail(
        **row.model_dump(),
        fees_note=r["fees_note"], official_url=r["official_url"], notes=r["notes"],
        portal_url=r["portal_url"], fee_amount=r["fee_amount"], fee_currency=r["fee_currency"],
        submitted_on=r["submitted_on"], reference=r["reference"],
        application_notes=r["application_notes"], requirements=evaluated, checks=checks,
        history=history, offers=offers, tasks=task_list, ready=ready,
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
        values = {k: v for k, v in (("city", data.city), ("website", data.website)) if v}
        update_row(conn, "university", found["id"], user_id, values)
        return found["id"]
    row = insert_row(
        conn, "university",
        {"user_id": user_id, "name": data.university_name, "country": data.country, "city": data.city, "website": data.website},
    )
    return row["id"]


def create_programme(conn: Conn, user_id: UUID, data: ProgrammeIn) -> UUID:
    if not data.name:
        raise api_error(422, "programme_required", "Give the programme a name.")
    values = {"user_id": user_id, "university_id": _university(conn, user_id, data)}
    values.update({f: getattr(data, f) for f in PROGRAMME_FIELDS if getattr(data, f) is not None})
    row = insert_row(conn, "programme", values)
    app = insert_row(conn, "application", {"user_id": user_id, "programme_id": row["id"], "status": data.status or "interested"})
    insert_row(conn, "status_history", {"user_id": user_id, "application_id": app["id"], "to_status": app["status"]})
    return row["id"]


def update_programme(conn: Conn, user_id: UUID, programme_id: UUID, data: ProgrammeIn) -> None:
    found = conn.execute(
        "select p.university_id, a.id as application_id, a.status from app.programme p "
        "join app.application a on a.programme_id = p.id where p.id = %s and p.user_id = %s",
        [programme_id, user_id],
    ).fetchone()
    if not found:
        raise _missing_programme
    changed = data.model_fields_set
    values = {}
    for f in PROGRAMME_FIELDS:
        if f in changed:
            value = getattr(data, f)
            if value is None and f in ("name", "tuition_currency", "tuition_period", "route", "recheck"):
                continue
            values[f] = value
    if data.university_name and data.country:
        values["university_id"] = _university(conn, user_id, data)
    update_row(conn, "programme", programme_id, user_id, values)
    if data.status and data.status != found["status"]:
        change_status(conn, user_id, found["application_id"], data.status, None)


def delete_programme(conn: Conn, user_id: UUID, programme_id: UUID) -> None:
    gone = conn.execute(
        "delete from app.programme where id = %s and user_id = %s returning university_id", [programme_id, user_id]
    ).fetchone()
    if not gone:
        raise _missing_programme
    # A university with no programmes left has nothing to show.
    conn.execute(
        "delete from app.university u where u.id = %s and u.user_id = %s "
        "and not exists (select 1 from app.programme p where p.university_id = u.id)",
        [gone["university_id"], user_id],
    )


def accept_programme(conn: Conn, user_id: UUID, programme_id: UUID) -> None:
    if not conn.execute(
        "update app.programme set accepted = true where id = %s and user_id = %s returning id",
        [programme_id, user_id],
    ).fetchone():
        raise _missing_programme


# Requirements -------------------------------------------------------------------------

_REQ_FIELDS = ("kind", "label", "test_name", "min_value", "document_slot", "subject_area", "waived",
               "source_url", "source_kind", "verified_on", "evidence")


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
    # Checked today, unless the person says otherwise.
    values.setdefault("verified_on", date.today())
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


def change_status(conn: Conn, user_id: UUID, application_id: UUID, status: str, note: str | None) -> None:
    if status not in STAGES:
        raise api_error(422, "bad_status", "That stage does not exist.")
    current = _application(conn, user_id, application_id)
    if current["status"] == status:
        return
    update_row(conn, "application", application_id, user_id, {"status": status})
    insert_row(conn, "status_history", {"user_id": user_id, "application_id": application_id, "from_status": current["status"], "to_status": status, "note": note})
    if status == "submitted" and not current["submitted_on"]:
        update_row(conn, "application", application_id, user_id, {"submitted_on": date.today()})


def update_application(conn: Conn, user_id: UUID, application_id: UUID, data: ApplicationIn) -> UUID:
    current = _application(conn, user_id, application_id)
    changed = data.model_fields_set
    values = {}
    for f in APPLICATION_FIELDS:
        if f in changed:
            value = getattr(data, f)
            if value is None and f == "fee_currency":
                continue
            values[f] = value
    update_row(conn, "application", application_id, user_id, values)
    if data.status:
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

