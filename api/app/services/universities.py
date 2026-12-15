"""Universities, programmes, requirements, applications and offers."""

from datetime import date
from decimal import Decimal
from uuid import UUID

from ..db import Conn
from ..errors import api_error
from ..schemas import Preferences
from ..schemas_planner import (
    ApplicationIn, CostEstimate, CostLine, DocumentItemIn, DocumentItemOut, FitItemIn, FitItemOut,
    FundingIn, FundingOut, HistoryOut, KeyDate, OfferIn, OfferOut, ProgrammeDetail, ProgrammeIn,
    ProgrammeRow, RecommenderIn, RecommenderOut, RequirementIn, RequirementOut, STAGES, UniversityOut,
)
from ..pipeline import areas as area_rules
from . import eligibility, tasks
from .eligibility import Facts
from .finance import _convert, money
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
# Statuses after which a deadline no longer needs action.
SETTLED = ("submitted", "under_review", "decision", "enrolled", "archived")

_missing_programme = api_error(404, "programme_not_found", "That programme no longer exists.")


# Reading ------------------------------------------------------------------------------

_SELECT = """
select p.*, u.name as university_name, u.country, u.city, u.website, u.logo_url,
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
        "count(*) filter (where required and status in ('final', 'submitted')) as done "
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


def _row(r: dict, requirements: list[dict], facts: Facts, today: date, progress: dict) -> ProgrammeRow:
    verdicts = [
        eligibility.evaluate(q, facts, today, r["recheck"])[0] for q in requirements
    ] + [c.verdict for c in eligibility.admission_checks(r, facts)]
    return ProgrammeRow(
        **{k: r[k] for k in ProgrammeRow.model_fields if k in r and k not in ("university", "eligibility", "days_left")},
        **progress,
        university=UniversityOut(id=r["university_id"], name=r["university_name"], country=r["country"], city=r["city"], website=r["website"], logo_url=r["logo_url"]),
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
    progress = _progress(conn, user_id, [r["application_id"] for r in rows])
    out = [_row(r, reqs[r["id"]], facts, today, progress[r["application_id"]]) for r in rows]
    return out, sum(1 for p in out if not p.accepted)


def _children(conn: Conn, user_id: UUID, table: str, parent: str, parent_id: UUID, order: str) -> list[dict]:
    return conn.execute(
        f"select * from app.{table} where user_id = %s and {parent}_id = %s order by {order}",  # noqa: S608
        [user_id, parent_id],
    ).fetchall()


_MONTHS = {"month": Decimal(1), "semester": Decimal(6), "year": Decimal(12)}


def _share(amount: Decimal, period: str, months: int | None) -> Decimal | None:
    """What an amount charged per `period` comes to over the whole programme."""
    if period == "total":
        return amount
    if not months:
        return None
    return amount * Decimal(months) / _MONTHS[period]


def cost_estimate(
    conn: Conn, user_id: UUID, p: dict, funding: list[dict], prefs: Preferences
) -> CostEstimate:
    """Everything the programme is expected to cost, in its own currency, from the figures entered.

    A figure that is missing or cannot be converted is listed under `missing` and never guessed.
    """
    to = p["tuition_currency"]
    table = RateTable.load(conn, user_id)
    months = p["duration_months"]
    missing: list[str] = []
    lines: list[CostLine] = []

    def line(key: str, label: str, amount: Decimal | None, note: str | None = None) -> None:
        lines.append(CostLine(key=key, label=label, amount=None if amount is None else money(amount), note=note))

    tuition = None
    if p["tuition_amount"] is None:
        missing.append("tuition")
    else:
        tuition = _share(p["tuition_amount"], p["tuition_period"], months)
        if tuition is None:
            missing.append("duration")
    line("tuition", "Tuition", tuition)

    if p["semester_contribution"] is not None:
        semesters = Decimal(months) / 6 if months else None
        if semesters is None:
            missing.append("duration")
        line("contribution", "Semester contribution", None if semesters is None else p["semester_contribution"] * semesters,
             f"{p['semester_contribution']:,.0f} per semester")
    elif p["country"] == "de":
        missing.append("semester contribution")

    living = None
    if p["living_cost_monthly"] is None:
        missing.append("living costs")
    elif months:
        living = p["living_cost_monthly"] * months
    else:
        missing.append("duration")
    line("living", "Living costs", living, f"{months} months" if months and living is not None else None)

    fee = None
    if p["fee_status"] == "waived":
        fee = Decimal(0)
    elif p["fee_amount"] is not None:
        fee = _convert(p["fee_amount"], p["fee_currency"], to, table, None, None).amount
        if fee is None:
            missing.append("exchange rate")
    else:
        missing.append("application fee")
    line("fee", "Application fee", fee, "Waived" if p["fee_status"] == "waived" else None)

    total = money(sum((x.amount for x in lines if x.amount is not None), Decimal(0)))
    awarded = Decimal(0)
    for f in funding:
        if f["status"] != "awarded" or f["amount"] is None:
            continue
        whole = _share(f["amount"], f["period"], months)
        converted = None if whole is None else _convert(whole, f["currency"], to, table, None, None).amount
        if converted is None:
            missing.append("exchange rate" if whole is not None else "duration")
        else:
            awarded += converted
    awarded = money(awarded)
    net = money(total - awarded)

    overall = conn.execute("select * from app.budget where user_id = %s and scope = 'overall'", [user_id]).fetchone()
    budget = None
    if overall:
        budget = _convert(overall["amount"], overall["currency"], to, table, None, None).amount
    elif prefs.budget_amount:
        budget = _convert(Decimal(prefs.budget_amount), prefs.budget_currency, to, table, None, None).amount
    missing = list(dict.fromkeys(missing))
    within = None
    if budget is not None:
        within = False if net > budget else (None if missing else True)
    return CostEstimate(
        currency=to, lines=lines, total=total, funding=awarded, net=net, missing=missing,
        funds_proof=p["funds_proof_amount"], budget=budget, within_budget=within,
        budget_gap=money(net - budget) if budget is not None else None,
    )


_KEY_DATES = (
    ("deadline", "Application deadline"), ("document_deadline", "Documents due"),
    ("lor_deadline", "Recommendation letters due"), ("test_score_deadline", "Test scores due"),
    ("scholarship_deadline", "Scholarship deadline"), ("decision_date", "Decision expected"),
)


def key_dates(r: dict, funding: list[dict], today: date) -> list[KeyDate]:
    items = [(k, label, r[k]) for k, label in _KEY_DATES if r[k]]
    items += [(f"funding:{f['id']}", f"{f['name']} deadline", f["deadline"]) for f in funding if f["deadline"]]
    return [KeyDate(key=k, label=label, date=d, days_left=(d - today).days) for k, label, d in sorted(items, key=lambda i: i[2])]


def get_detail(
    conn: Conn, user_id: UUID, programme_id: UUID, facts: Facts, today: date, prefs: Preferences
) -> ProgrammeDetail:
    r = conn.execute(_SELECT + " and p.id = %s", [user_id, programme_id]).fetchone()
    if not r:
        raise _missing_programme
    requirements = _requirements(conn, user_id, [programme_id])[programme_id]
    progress = _progress(conn, user_id, [r["application_id"]])[r["application_id"]]
    row = _row(r, requirements, facts, today, progress)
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
    documents = _children(conn, user_id, "application_document", "application", r["application_id"], "position, created_at")
    recommenders = _children(conn, user_id, "recommender", "application", r["application_id"], "created_at")
    funding = _children(conn, user_id, "funding", "programme", programme_id, "created_at")
    fit = _children(conn, user_id, "fit_item", "programme", programme_id, "kind, created_at")
    grade, how = eligibility.converted_grade(r, facts) if r["min_gpa"] is not None and r["gpa_scale"] else (None, None)
    if r["country"] == "de" and r["pass_grade"] is not None and not (r["gpa_scale"] == "de" and grade is not None):
        # Germany asks for the German grade even when the minimum is written another way.
        r_de = {**r, "gpa_scale": "de"}
        grade, how = eligibility.converted_grade(r_de, facts)
    # Nothing is missing, no task still waits on another, and the checklist is done.
    open_documents = any(d["required"] and d["status"] not in ("final", "submitted") for d in documents)
    open_letters = any(x["status"] not in ("submitted", "declined") for x in recommenders)
    ready = (
        not any(c.code in ("missing", "incomplete", "unreadable") for c in checks)
        and not any(t.blocked_by for t in task_list if not t.done)
        and not open_documents and not open_letters
    )
    extra = {
        k: r[k] for k in ProgrammeDetail.model_fields
        if k in r and k not in ProgrammeRow.model_fields and k not in (
            "requirements", "checks", "history", "offers", "tasks", "ready", "admission_checks",
            "documents", "recommenders", "funding", "fit_items", "cost", "key_dates",
            "grade_converted", "grade_how", "application_notes")
    }
    return ProgrammeDetail(
        **row.model_dump(), **extra,
        application_notes=r["application_notes"], requirements=evaluated, checks=checks,
        history=history, offers=offers, tasks=task_list, ready=ready,
        admission_checks=eligibility.admission_checks(r, facts),
        grade_converted=grade, grade_how=how,
        documents=[DocumentItemOut(**d) for d in documents],
        recommenders=[RecommenderOut(**d) for d in recommenders],
        funding=[FundingOut(**d) for d in funding],
        fit_items=[FitItemOut(**d) for d in fit],
        cost=cost_estimate(conn, user_id, r, funding, prefs),
        key_dates=key_dates(r, funding, today),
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
        values = {k: v for k, v in (("city", data.city), ("website", data.website), ("logo_url", data.logo_url)) if v}
        update_row(conn, "university", found["id"], user_id, values)
        return found["id"]
    row = insert_row(
        conn, "university",
        {"user_id": user_id, "name": data.university_name, "country": data.country, "city": data.city,
         "website": data.website, "logo_url": data.logo_url},
    )
    return row["id"]


def create_programme(conn: Conn, user_id: UUID, data: ProgrammeIn) -> UUID:
    if not data.name:
        raise api_error(422, "programme_required", "Give the programme a name.")
    values = {"user_id": user_id, "university_id": _university(conn, user_id, data)}
    values.update({f: getattr(data, f) for f in PROGRAMME_FIELDS if getattr(data, f) is not None})
    row = insert_row(conn, "programme", values)
    extra = {
        f: getattr(data, f) for f in FORM_APPLICATION_FIELDS
        if getattr(data, f) is not None
    }
    app = insert_row(conn, "application", {"user_id": user_id, "programme_id": row["id"], "status": data.status or "interested", **extra})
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
            if value is None and f in KEEP_WHEN_EMPTY:
                continue
            values[f] = value
    if data.university_name and data.country:
        values["university_id"] = _university(conn, user_id, data)
    update_row(conn, "programme", programme_id, user_id, values)
    application_values = {
        f: getattr(data, f) for f in FORM_APPLICATION_FIELDS
        if f in changed and not (getattr(data, f) is None and f in KEEP_APPLICATION)
    }
    if application_values:
        update_row(conn, "application", found["application_id"], user_id, application_values)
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
               "source_url", "source_kind", "verified_on", "evidence", "section_min", "validity_months")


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
            if value is None and f in KEEP_APPLICATION:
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



# Checklist, recommenders, funding and fit ----------------------------------------------
#
# Four small lists with the same shape: a row belongs to an application or a programme, and
# every change answers with the programme so the page can redraw.

_CHILDREN = {
    "document": dict(table="application_document", parent="application", fields=("kind", "label", "required", "status", "note"),
                     needs=("kind", "label"), keep=("required", "status")),
    "recommender": dict(table="recommender", parent="application",
                        fields=("name", "role", "email", "status", "requested_on", "due_on", "submitted_on", "note"),
                        needs=("name",), keep=("status",)),
    "funding": dict(table="funding", parent="programme",
                    fields=("name", "kind", "amount", "currency", "period", "deadline", "eligibility", "url", "status", "note"),
                    needs=("name",), keep=("kind", "currency", "period", "status")),
    "fit": dict(table="fit_item", parent="programme", fields=("kind", "name", "detail", "url", "interest"),
                needs=("kind", "name"), keep=("kind",)),
}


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


def add_child(conn: Conn, user_id: UUID, kind: str, parent_id: UUID, data) -> UUID:
    spec = _CHILDREN[kind]
    programme_id = _owner_programme(conn, user_id, spec, parent_id)
    values = {f: getattr(data, f) for f in spec["fields"] if getattr(data, f) is not None}
    for f in spec["needs"]:
        if f not in values:
            raise api_error(422, f"{kind}_incomplete", f"{f.replace('_', ' ').capitalize()} is needed.")
    if kind == "document":
        if values["kind"] != "other" and conn.execute(
            "select 1 from app.application_document where application_id = %s and kind = %s", [parent_id, values["kind"]]
        ).fetchone():
            raise api_error(409, "document_exists", "That document is already on the list.")
        values["position"] = conn.execute(
            "select coalesce(max(position) + 1, 0) as n from app.application_document where application_id = %s", [parent_id]
        ).fetchone()["n"]
    if kind == "recommender" and values.get("status") == "submitted":
        values.setdefault("submitted_on", date.today())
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
    # A letter that has arrived has a date; a document marked sent keeps what was typed.
    if kind == "recommender" and values.get("status") == "submitted" and "submitted_on" not in values:
        values["submitted_on"] = date.today()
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
    have = {r["kind"] for r in conn.execute("select kind from app.application_document where application_id = %s", [application_id]).fetchall()}
    position = conn.execute(
        "select coalesce(max(position) + 1, 0) as n from app.application_document where application_id = %s", [application_id]
    ).fetchone()["n"]
    for kind, label in STANDARD_DOCUMENTS[country]:
        if kind not in have:
            insert_row(conn, "application_document", {"user_id": user_id, "application_id": application_id, "kind": kind, "label": label, "position": position})
            position += 1
    return programme_id
