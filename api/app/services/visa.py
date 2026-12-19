"""Visa, pre-departure and arrival checklists for the country the toggle is on.

The standard items are made once. The app ticks some from other records (an accepted offer, a paid
blocked account); the rest are the owner's. This is organisation, not immigration advice: every
item links to an official page to check.
"""

from datetime import date, timedelta
from uuid import UUID

from .. import countries
from ..db import Conn
from ..errors import api_error
from ..schemas_planner import VisaItemIn, VisaItemOut, VisaList
from .activity import log
from .eligibility import Facts
from .finance import add_months
from .profile import insert_row, update_row

_US_STUDY = "https://travel.state.gov/content/travel/en/us-visas/study/student-visa.html"
_US_SEVIS = "https://studyinthestates.dhs.gov/students"
_DE_VISA = "https://www.make-it-in-germany.com/en/visa-residence"
_DE_DAAD = "https://www.daad.de/en/study-and-research-in-germany/plan-your-studies/"

# (key, title, phase, days from the start of term (negative is before), official page)
TEMPLATES: dict[str, list[tuple[str, str, str, int | None, str | None]]] = {
    "us": [
        ("offer", "Accept your offer", "before", None, None),
        ("deposit", "Pay the enrollment deposit", "before", -150, None),
        ("i20", "Receive your I-20", "visa", -120, _US_STUDY),
        ("sevis", "Pay the SEVIS I-901 fee", "visa", -110, _US_SEVIS),
        ("ds160", "Complete the DS-160 form", "visa", -105, _US_STUDY),
        ("appointment", "Book your F-1 visa appointment", "visa", -100, _US_STUDY),
        ("interview", "Attend the visa interview", "visa", -75, _US_STUDY),
        ("passport", "Passport valid for six months after you start", "before", None, None),
        ("insurance", "Arrange health insurance", "before", -45, None),
        ("housing", "Arrange housing", "before", -45, None),
        ("flight", "Book your flight", "before", -30, None),
        ("orientation", "Attend orientation and register for classes", "arrival", 0, _US_SEVIS),
    ],
    "de": [
        ("offer", "Accept your admission", "before", None, None),
        ("enrol", "Enroll at the university (Immatrikulation)", "before", -60, _DE_DAAD),
        ("blocked", "Open the blocked account (Sperrkonto)", "visa", -120, _DE_VISA),
        ("insurance", "Arrange German health insurance", "visa", -100, _DE_VISA),
        ("appointment", "Book your visa appointment at the German mission", "visa", -120, _DE_VISA),
        ("visa", "Apply for the national visa for study", "visa", -90, _DE_VISA),
        ("passport", "Passport valid for six months after you start", "before", None, None),
        ("housing", "Find housing", "before", -60, _DE_DAAD),
        ("flight", "Book your flight", "before", -30, None),
        ("anmeldung", "Register your address (Anmeldung)", "arrival", 14, _DE_DAAD),
        ("residence", "Apply for your residence permit", "arrival", 30, _DE_VISA),
    ],
}

# The usual order of the standard steps. A hint shown beside a step; nothing is ever blocked by it.
AFTER: dict[str, dict[str, tuple[str, ...]]] = {
    "us": {"sevis": ("i20",), "appointment": ("ds160", "sevis"), "interview": ("appointment",)},
    "de": {"visa": ("appointment", "blocked"), "anmeldung": ("housing",), "residence": ("anmeldung",)},
}

_missing = api_error(404, "visa_item_not_found", "That item no longer exists.")


def _start(facts: Facts) -> date | None:
    if facts.target_intake:
        term, year = facts.target_intake
        return date(year, countries.INTAKE_MONTH[term], 1)
    return None


def ensure(conn: Conn, user_id: UUID, country: str, facts: Facts) -> None:
    start = _start(facts)
    have = {
        r["template_key"]: r for r in conn.execute(
            "select id, template_key, due_date from app.visa_item where user_id = %s and country = %s "
            "and template_key is not null", [user_id, country],
        ).fetchall()
    }
    for position, (key, title, phase, offset, url) in enumerate(TEMPLATES[country]):
        due = start + timedelta(days=offset) if start and offset is not None else None
        if key in have:
            # A date that was waiting for an intake is filled in once there is one.
            if have[key]["due_date"] is None and due:
                update_row(conn, "visa_item", have[key]["id"], user_id, {"due_date": due})
            continue
        insert_row(conn, "visa_item", {
            "user_id": user_id, "country": country, "position": position, "template_key": key,
            "title": title, "phase": phase, "due_date": due, "source_url": url,
        })


def _evidence(conn: Conn, user_id: UUID, country: str, key: str, facts: Facts) -> str | None:
    """Why the app can tick an item itself, or None when it cannot."""
    q = conn.execute
    if key == "offer":
        if q("select 1 from app.offer o join app.application a on a.id = o.application_id "
             "join app.programme p on p.id = a.programme_id join app.university u on u.id = p.university_id "
             "where o.user_id = %s and u.country = %s and o.response = 'accepted'", [user_id, country]).fetchone():
            return "You accepted an offer."
    if key in ("enrol",) and q(
        "select 1 from app.application a join app.programme p on p.id = a.programme_id "
        "join app.university u on u.id = p.university_id where a.user_id = %s and u.country = %s "
        "and a.status = 'enrolled'", [user_id, country]).fetchone():
        return "An application is marked Enrolled."
    paid = {
        "deposit": ("deposit", None), "blocked": ("blocked_account", None), "sevis": ("visa_fee", "%SEVIS%"),
        "insurance": ("insurance", None), "flight": ("flight", None), "housing": ("housing", None),
    }.get(key)
    if paid:
        category, like = paid
        if q("select 1 from app.expense where user_id = %s and category = %s and status = 'paid' "
             "and (country is null or country = %s) and (%s::text is null or title ilike %s)",
             [user_id, category, country, like, like]).fetchone():
            return "A matching expense is marked paid."
    if key == "passport":
        start = _start(facts)
        if start and facts.passport_expiry and facts.passport_expiry >= add_months(start, countries.PASSPORT_WARNING_MONTHS):
            return "Your passport is valid long enough."
    return None


def sync(conn: Conn, user_id: UUID, facts: Facts, today: date | None = None) -> None:
    country = facts.country
    ensure(conn, user_id, country, facts)
    for item in conn.execute(
        "select * from app.visa_item where user_id = %s and country = %s and template_key is not null",
        [user_id, country],
    ).fetchall():
        reason = _evidence(conn, user_id, country, item["template_key"], facts)
        # The status is checked again inside the update: two requests can run this at once, and only
        # the one that changes the row may log it.
        if reason and item["status"] == "todo":
            if conn.execute(
                "update app.visa_item set status = 'done', status_source = 'auto' "
                "where id = %s and user_id = %s and status = 'todo'", [item["id"], user_id]
            ).rowcount:
                log(conn, user_id, "auto.visa_done", {"message": f"Ticked “{item['title']}”: {reason}"})
        elif not reason and item["status"] == "done" and item["status_source"] == "auto":
            if conn.execute(
                "update app.visa_item set status = 'todo', status_source = 'manual' "
                "where id = %s and user_id = %s and status = 'done' and status_source = 'auto'", [item["id"], user_id]
            ).rowcount:
                log(conn, user_id, "auto.visa_reset", {"message": f"“{item['title']}” is open again: what ticked it no longer holds."})


def list_items(conn: Conn, user_id: UUID, facts: Facts) -> VisaList:
    country = facts.country
    ensure(conn, user_id, country, facts)
    rows = conn.execute(
        "select * from app.visa_item where user_id = %s and country = %s order by position, created_at",
        [user_id, country],
    ).fetchall()
    titles = {r["template_key"]: r["title"] for r in rows if r["template_key"]}
    items = []
    for r in rows:
        reason = _evidence(conn, user_id, country, r["template_key"], facts) if r["template_key"] else None
        items.append(VisaItemOut(
            **r, reason=reason if r["status_source"] == "auto" and r["status"] == "done" else None,
            after=[titles[k] for k in AFTER[country].get(r["template_key"], ()) if k in titles],
        ))
    return VisaList(country=country, items=items, intake_start=_start(facts))


def add_item(conn: Conn, user_id: UUID, country: str, data: VisaItemIn) -> UUID:
    if not data.title:
        raise api_error(422, "visa_incomplete", "Give the item a title.")
    position = conn.execute(
        "select coalesce(max(position) + 1, 0) as n from app.visa_item where user_id = %s and country = %s",
        [user_id, country],
    ).fetchone()["n"]
    return insert_row(conn, "visa_item", {
        "user_id": user_id, "country": country, "position": position, "title": data.title,
        "phase": data.phase or "before", "status": data.status or "todo", "due_date": data.due_date,
        "notes": data.notes, "source_url": data.source_url,
    })["id"]


def update_item(conn: Conn, user_id: UUID, item_id: UUID, data: VisaItemIn, active: str) -> None:
    row = conn.execute("select * from app.visa_item where id = %s and user_id = %s", [item_id, user_id]).fetchone()
    if not row:
        raise _missing
    countries.require(row["country"], active, "change this item")
    values = {}
    for f in ("title", "phase", "status", "due_date", "notes", "source_url"):
        if f in data.model_fields_set:
            value = getattr(data, f)
            if value is None and f in ("title", "phase", "status"):
                continue
            values[f] = value
    if "status" in values:
        values["status_source"] = "manual"
    update_row(conn, "visa_item", item_id, user_id, values)


def delete_item(conn: Conn, user_id: UUID, item_id: UUID, active: str) -> None:
    row = conn.execute(
        "select country, template_key from app.visa_item where id = %s and user_id = %s", [item_id, user_id]
    ).fetchone()
    if not row:
        raise _missing
    countries.require(row["country"], active, "remove this item")
    if row["template_key"]:
        raise api_error(409, "standard_step", "A standard step cannot be removed. Mark it “Not needed” instead.")
    conn.execute("delete from app.visa_item where id = %s and user_id = %s", [item_id, user_id])
