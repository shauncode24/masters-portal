"""The application fee and its expense, kept in step in both directions.

Whichever was edited last wins. The expense is created once; if it is deleted by hand it is not
made again.
"""

from datetime import date
from uuid import UUID

from psycopg.types.json import Jsonb

from .. import clock
from ..db import Conn
from . import profile  # a module import: profile loads this file in turn
from .activity import log


def _expense(conn: Conn, user_id: UUID, application_id: UUID) -> dict | None:
    return conn.execute(
        "select * from app.expense where application_id = %s and user_id = %s "
        "and category = 'application_fee' order by created_at limit 1",
        [application_id, user_id],
    ).fetchone()


def push(conn: Conn, user_id: UUID, application_id: UUID, fx) -> None:
    """Application fee fields -> the application_fee expense."""
    from . import finance

    a = conn.execute(
        "select a.*, p.deadline, u.id as university_id, u.name as university, u.country "
        "from app.application a join app.programme p on p.id = a.programme_id "
        "join app.university u on u.id = p.university_id where a.id = %s and a.user_id = %s",
        [application_id, user_id],
    ).fetchone()
    if not a:
        return
    expense = _expense(conn, user_id, application_id)
    if a["fee_status"] == "waived":
        if expense and expense["status"] != "paid":
            conn.execute("delete from app.expense where id = %s and user_id = %s", [expense["id"], user_id])
        return
    if a["fee_amount"] is None:
        return
    paid = a["fee_status"] == "paid"
    wanted = {"amount": a["fee_amount"], "currency": a["fee_currency"]}
    if expense is None:
        if (a["automations"] or {}).get("fee"):
            return  # made once; deleting it by hand is respected
        row = profile.insert_row(conn, "expense", {
            "user_id": user_id, "title": f"Application fee: {a['university']}", "category": "application_fee",
            "stage": "application", "status": "paid" if paid else "planned",
            "expense_date": (a["fee_paid_on"] if paid and a["fee_paid_on"] else None) or a["deadline"] or clock.today(),
            "country": a["country"], "university_id": a["university_id"], "application_id": application_id,
            **wanted,
        })
        if paid:
            finance.lock_rates(conn, user_id, fx, row)
        _mark(conn, user_id, application_id, "fee")
        log(conn, user_id, "auto.fee_expense", {
            "message": f"Added the application fee for {a['university']} to your expenses.",
            "application": str(application_id),
        })
        return
    values = {k: v for k, v in wanted.items() if expense[k] != v}
    if paid and expense["status"] != "paid":
        values["status"] = "paid"
        values["expense_date"] = a["fee_paid_on"] or clock.today()
    elif not paid and expense["status"] == "paid":
        values["status"] = "planned"
    elif paid and a["fee_paid_on"] and expense["expense_date"] != a["fee_paid_on"]:
        values["expense_date"] = a["fee_paid_on"]
    if values:
        profile.update_row(conn, "expense", expense["id"], user_id, values)
        row = conn.execute("select * from app.expense where id = %s", [expense["id"]]).fetchone()
        if row["status"] == "paid":
            finance.lock_rates(conn, user_id, fx, row)
        elif row["locked_rates"]:
            conn.execute("update app.expense set locked_rates = null where id = %s", [expense["id"]])


def pull(conn: Conn, user_id: UUID, expense: dict) -> None:
    """A fee expense that was edited -> the application's fee fields."""
    if expense["category"] != "application_fee" or not expense["application_id"]:
        return
    a = conn.execute(
        "select * from app.application where id = %s and user_id = %s", [expense["application_id"], user_id]
    ).fetchone()
    if not a:
        return
    values = {}
    if expense["amount"] is not None and a["fee_amount"] != expense["amount"]:
        values["fee_amount"] = expense["amount"]
    if a["fee_currency"] != expense["currency"]:
        values["fee_currency"] = expense["currency"]
    if expense["status"] == "paid":
        if a["fee_status"] != "paid":
            values["fee_status"] = "paid"
        if a["fee_paid_on"] != expense["expense_date"]:
            values["fee_paid_on"] = expense["expense_date"]
    elif a["fee_status"] == "paid":
        values["fee_status"] = "unpaid"
        values["fee_paid_on"] = None
    if values:
        profile.update_row(conn, "application", a["id"], user_id, values)


def _mark(conn: Conn, user_id: UUID, application_id: UUID, key: str) -> None:
    conn.execute(
        "update app.application set automations = automations || %s where id = %s and user_id = %s",
        [Jsonb({key: True}), application_id, user_id],
    )
