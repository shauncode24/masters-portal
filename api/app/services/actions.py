"""Bigger changes that always show what they will do first: answering an offer, moving a
programme to the other country, copying requirements and turning an old CGPA rule into the
programme's grade rule."""

from datetime import date, timedelta
from decimal import Decimal
from uuid import UUID

from .. import countries
from ..db import Conn
from ..errors import api_error
from ..schemas import Intake, MeUpdate
from ..schemas_planner import AcceptPlan, MovePlan, PlanLine
from . import account, universities
from .activity import log
from .finance import money
from .profile import insert_row, update_row

OPEN = ("interested", "shortlisted", "researching", "preparing")


def _application(conn: Conn, user_id: UUID, application_id: UUID) -> dict:
    row = conn.execute(
        "select a.*, p.*, a.id as application_id, a.status as status, a.notes as application_notes, "
        "p.id as programme_id, p.name as programme, u.name as university, u.country, u.id as university_id "
        "from app.application a join app.programme p on p.id = a.programme_id "
        "join app.university u on u.id = p.university_id where a.id = %s and a.user_id = %s",
        [application_id, user_id],
    ).fetchone()
    if not row:
        raise api_error(404, "application_not_found", "That application no longer exists.")
    return row


def _start(p: dict) -> date | None:
    if p["intake_term"] and p["intake_year"]:
        return date(p["intake_year"], countries.INTAKE_MONTH[p["intake_term"]], 1)
    return None


# Answering an offer ---------------------------------------------------------------------------


def _semester_tuition(p: dict) -> Decimal | None:
    amount, period, months = p["tuition_amount"], p["tuition_period"], p["duration_months"]
    if amount is None:
        return None
    if period == "semester":
        return amount
    if period == "year":
        return amount / 2
    return amount * 6 / Decimal(months) if months else None


def accept_plan(conn: Conn, user_id: UUID, application_id: UUID) -> AcceptPlan:
    a = _application(conn, user_id, application_id)
    offer = conn.execute(
        "select * from app.offer where application_id = %s and user_id = %s order by created_at desc limit 1",
        [application_id, user_id],
    ).fetchone()
    if not offer or offer["response"] == "pending":
        raise api_error(409, "no_answer", "Answer the offer first.")
    lines: list[PlanLine] = []
    where = f"{a['university']}"
    if offer["response"] == "declined":
        if a["status"] != "archived":
            lines.append(PlanLine(key="archive", label="Archive this application", detail=f"{where} · {a['programme']}"))
        return AcceptPlan(application_id=application_id, programme_id=a["programme_id"], response="declined", lines=lines)

    if a["status"] != "enrolled":
        lines.append(PlanLine(key="stage", label="Move the application to Enrolled", detail=where))
    planned = [r["title"] for r in conn.execute(
        "select title from app.expense where user_id = %s and application_id = %s", [user_id, application_id]).fetchall()]
    asked = [r["title"] for r in conn.execute(
        "select title from app.task where user_id = %s and application_id = %s", [user_id, application_id]).fetchall()]
    done = {
        "expense:tuition": any(t.startswith("First semester tuition:") for t in planned),
        "expense:contribution": any(t.startswith("Semester contribution:") for t in planned),
        "expense:funds": any(t.startswith(("Blocked account:", "Proof of funds:")) for t in planned),
        "task:reply": any(t.startswith("Confirm your place at ") for t in asked),
        "task:visa": "Start the visa and relocation checklist" in asked,
    }
    start = _start(a)
    cur = a["tuition_currency"]
    first = _semester_tuition(a)
    if first is None:
        lines.append(PlanLine(key="expense:tuition", label="First semester tuition", blocked="No tuition amount is entered for this programme."))
    else:
        lines.append(PlanLine(
            key="expense:tuition", label="Plan the first semester's tuition as an expense",
            detail=f"{money(first):,.2f} {cur}" + (f", due {start:%d %b %Y}" if start else ""),
        ))
    if a["semester_contribution"] is not None:
        lines.append(PlanLine(
            key="expense:contribution", label="Plan the semester contribution as an expense",
            detail=f"{a['semester_contribution']:,.2f} {cur}",
        ))
    if a["funds_proof_amount"] is not None:
        label = "blocked account" if a["country"] == "de" else "proof of funds"
        lines.append(PlanLine(
            key="expense:funds", label=f"Plan the {label} as an expense",
            detail=f"{a['funds_proof_amount']:,.2f} {cur}",
        ))
    else:
        lines.append(PlanLine(
            key="expense:funds", label="Blocked account" if a["country"] == "de" else "Proof of funds",
            blocked="No amount is entered for this programme.",
        ))
    lines.append(PlanLine(
        key="expense:deposit", label="Enrollment deposit",
        blocked="The programme has no deposit amount. Add it as an expense when you know it.",
    ))
    lines.append(PlanLine(
        key="task:reply", label="Add a task to confirm your place",
        detail=f"Due {offer['response_deadline']:%d %b %Y}" if offer["response_deadline"] else "Due in a week",
    ))
    lines.append(PlanLine(key="task:visa", label="Add a task to start the visa and relocation checklist"))
    prefs = account.get_me(conn, user_id, "").preferences
    chosen = prefs.intake.get(a["country"])
    if a["intake_term"] and a["intake_year"] and (not chosen or (chosen.term, chosen.year) != (a["intake_term"], a["intake_year"])):
        lines.append(PlanLine(
            key="intake", label="Set your target intake to this programme's",
            detail=f"{a['intake_term'].title()} {a['intake_year']}",
        ))
    others = conn.execute(
        "select count(*) as n from app.application a join app.programme p on p.id = a.programme_id "
        "join app.university u on u.id = p.university_id where a.user_id = %s and a.id <> %s "
        "and u.country = %s and a.status = any(%s)",
        [user_id, application_id, a["country"], list(OPEN)],
    ).fetchone()["n"]
    if others:
        lines.append(PlanLine(
            key="archive_others", label=f"Archive your {others} other open application{'s' if others != 1 else ''} in {countries.NAMES[a['country']]}",
            default=False,
        ))
    for line in lines:
        if done.get(line.key):
            line.blocked, line.detail = "Already added.", None
    return AcceptPlan(application_id=application_id, programme_id=a["programme_id"], response="accepted", lines=lines)


def _planned_expense(conn: Conn, user_id: UUID, a: dict, *, title: str, category: str, stage: str, amount: Decimal, due: date) -> None:
    """Fill a starter cost that has no amount yet, or add a planned one."""
    starter = conn.execute(
        "select id from app.expense where user_id = %s and category = %s and amount is null and country = %s "
        "and application_id is null and status = 'estimated' and recurrence = 'none' order by created_at limit 1",
        [user_id, category, a["country"]],
    ).fetchone()
    values = {
        "title": title, "amount": money(amount), "currency": a["tuition_currency"], "status": "planned",
        "expense_date": due, "university_id": a["university_id"], "application_id": a["application_id"],
    }
    if starter:
        update_row(conn, "expense", starter["id"], user_id, values)
    else:
        insert_row(conn, "expense", {
            "user_id": user_id, "category": category, "stage": stage, "country": a["country"], **values,
        })


def apply_plan(conn: Conn, user_id: UUID, application_id: UUID, keys: list[str], today: date) -> UUID:
    plan = accept_plan(conn, user_id, application_id)
    a = _application(conn, user_id, application_id)
    allowed = {line.key for line in plan.lines if not line.blocked}
    chosen = [k for k in keys if k in allowed]
    start = _start(a)
    done = []
    if "stage" in chosen:
        universities.change_status(conn, user_id, application_id, "enrolled", "Offer accepted")
        done.append("moved to Enrolled")
    if "archive" in chosen:
        universities.change_status(conn, user_id, application_id, "archived", "Offer declined")
        done.append("archived")
    if "expense:tuition" in chosen:
        _planned_expense(conn, user_id, a, title=f"First semester tuition: {a['university']}", category="tuition",
                         stage="study", amount=_semester_tuition(a), due=start or today)
        done.append("tuition planned")
    if "expense:contribution" in chosen:
        _planned_expense(conn, user_id, a, title=f"Semester contribution: {a['university']}", category="tuition",
                         stage="study", amount=a["semester_contribution"], due=start or today)
        done.append("semester contribution planned")
    if "expense:funds" in chosen:
        label = "Blocked account" if a["country"] == "de" else "Proof of funds"
        _planned_expense(conn, user_id, a, title=f"{label}: {a['university']}", category="blocked_account",
                         stage="visa", amount=a["funds_proof_amount"], due=(start - timedelta(days=90)) if start else today)
        done.append("funds planned")
    offer = conn.execute(
        "select response_deadline from app.offer where application_id = %s order by created_at desc limit 1", [application_id]
    ).fetchone()
    if "task:reply" in chosen:
        insert_row(conn, "task", {
            "user_id": user_id, "application_id": application_id, "title": f"Confirm your place at {a['university']}",
            "due_date": (offer and offer["response_deadline"]) or today + timedelta(days=7),
            "category": "application", "priority": "high",
        })
        done.append("task added")
    if "task:visa" in chosen:
        insert_row(conn, "task", {
            "user_id": user_id, "application_id": application_id, "title": "Start the visa and relocation checklist",
            "due_date": today + timedelta(days=7), "category": "visa",
        })
    if "intake" in chosen:
        account.update_me(conn, user_id, MeUpdate(intake={a["country"]: Intake(term=a["intake_term"], year=a["intake_year"])}))
        done.append("intake set")
    if "archive_others" in chosen:
        for row in conn.execute(
            "select a.id from app.application a join app.programme p on p.id = a.programme_id "
            "join app.university u on u.id = p.university_id where a.user_id = %s and a.id <> %s "
            "and u.country = %s and a.status = any(%s)",
            [user_id, application_id, a["country"], list(OPEN)],
        ).fetchall():
            universities.change_status(conn, user_id, row["id"], "archived", "Another offer was accepted")
        done.append("others archived")
    if done:
        log(conn, user_id, "offer.answered", {
            "message": f"Answered the offer from {a['university']}: " + ", ".join(done) + ".",
            "programme_id": str(a["programme_id"]),
        })
    return a["programme_id"]


# Moving to the other country -----------------------------------------------------------------

_STAYS = ["name, degree, discipline, dates and notes", "tuition and every other amount, as typed (nothing is converted)",
          "requirements, tasks, funding, fit items and history", "your files and the application's status"]


def _move_values(p: dict, to: str) -> tuple[dict, list[str], list[str]]:
    values: dict = {}
    changes: list[str] = []
    clears: list[str] = []
    if to == "us":
        if p["route"] == "uni_assist":
            values["route"] = "direct"
            changes.append("Route changes from uni-assist to direct")
        if p["aps_required"] is not None:
            values["aps_required"] = None
            clears.append("The APS requirement")
        if p["semester_contribution"] is not None:
            values["semester_contribution"] = None
            clears.append("The semester contribution")
        if p["gpa_scale"] == "de":
            values["gpa_scale"] = None
            clears.append("The German grade scale of the minimum grade")
    if p["credit_unit"] != ("ects" if to == "de" else "credit_hours"):
        values["credit_unit"] = "ects" if to == "de" else "credit_hours"
        changes.append("Credits are counted in " + ("ECTS" if to == "de" else "credit hours"))
        if p["credits"] is not None:
            values["credits"] = None
            clears.append("The credits figure (the unit changed)")
    return values, changes, clears


def move_plan(conn: Conn, user_id: UUID, programme_id: UUID) -> MovePlan:
    p = conn.execute(
        "select p.*, u.country, u.name as university from app.programme p join app.university u on u.id = p.university_id "
        "where p.id = %s and p.user_id = %s", [programme_id, user_id],
    ).fetchone()
    if not p:
        raise api_error(404, "programme_not_found", "That programme no longer exists.")
    to = countries.OTHER[p["country"]]
    _, changes, clears = _move_values(p, to)
    changes.insert(0, f"It moves from {countries.NAMES[p['country']]} to {countries.NAMES[to]}")
    changes.append("Linked expenses move with it")
    if to == "us":
        clears.append("The APS certificate on the checklist")
    changes.append(f"The usual {countries.NAMES[to]} documents are added to the checklist")
    return MovePlan(programme_id=programme_id, to_country=to, keeps=_STAYS, changes=changes, clears=clears)


def move_programme(conn: Conn, user_id: UUID, programme_id: UUID) -> str:
    p = conn.execute(
        "select p.*, u.country, u.name as university, u.city, u.website, u.logo_url, u.ranking, u.id as old_university, "
        "a.id as application_id from app.programme p join app.university u on u.id = p.university_id "
        "join app.application a on a.programme_id = p.id where p.id = %s and p.user_id = %s", [programme_id, user_id],
    ).fetchone()
    if not p:
        raise api_error(404, "programme_not_found", "That programme no longer exists.")
    to = countries.OTHER[p["country"]]
    values, _, _ = _move_values(p, to)
    found = conn.execute(
        "select id from app.university where user_id = %s and country = %s and lower(name) = lower(%s)",
        [user_id, to, p["university"]],
    ).fetchone()
    university_id = found["id"] if found else insert_row(conn, "university", {
        "user_id": user_id, "name": p["university"], "country": to, "city": p["city"],
        "website": p["website"], "logo_url": p["logo_url"], "ranking": p["ranking"],
    })["id"]
    update_row(conn, "programme", programme_id, user_id, {"university_id": university_id, **values})
    conn.execute(
        "delete from app.university u where u.id = %s and u.user_id = %s "
        "and not exists (select 1 from app.programme x where x.university_id = u.id)",
        [p["old_university"], user_id],
    )
    conn.execute(
        "update app.expense set country = %s, university_id = %s where application_id = %s and user_id = %s",
        [to, university_id, p["application_id"], user_id],
    )
    if to == "us":
        conn.execute(
            "delete from app.application_document where application_id = %s and user_id = %s and kind = 'aps'",
            [p["application_id"], user_id],
        )
    universities.add_standard_documents(conn, user_id, p["application_id"])
    log(conn, user_id, "programme.moved", {
        "message": f"Moved {p['university']} · {p['name']} to {countries.NAMES[to]}.",
        "programme_id": str(programme_id),
    })
    return to


# Requirements ---------------------------------------------------------------------------------


def copy_requirements(conn: Conn, user_id: UUID, programme_id: UUID, source_id: UUID) -> int:
    for pid in (programme_id, source_id):
        if not conn.execute("select 1 from app.programme where id = %s and user_id = %s", [pid, user_id]).fetchone():
            raise api_error(404, "programme_not_found", "That programme no longer exists.")
    have = {
        (r["kind"], r["label"].lower())
        for r in conn.execute("select kind, label from app.programme_requirement where programme_id = %s", [programme_id]).fetchall()
    }
    position = conn.execute(
        "select coalesce(max(position) + 1, 0) as n from app.programme_requirement where programme_id = %s", [programme_id]
    ).fetchone()["n"]
    copied = 0
    for r in conn.execute(
        "select * from app.programme_requirement where programme_id = %s and user_id = %s order by position",
        [source_id, user_id],
    ).fetchall():
        if (r["kind"], r["label"].lower()) in have:
            continue
        values = {k: r[k] for k in (
            "kind", "label", "test_name", "min_value", "document_slot", "subject_area", "waived", "source_url",
            "source_kind", "verified_on", "evidence", "section_min", "section_mins", "validity_months")}
        insert_row(conn, "programme_requirement", {"user_id": user_id, "programme_id": programme_id, "position": position, **values})
        position += 1
        copied += 1
    return copied


def cgpa_to_grade_rule(conn: Conn, user_id: UUID, requirement_id: UUID) -> UUID:
    r = conn.execute(
        "select * from app.programme_requirement where id = %s and user_id = %s", [requirement_id, user_id]
    ).fetchone()
    if not r or r["kind"] != "cgpa":
        raise api_error(404, "requirement_not_found", "That requirement no longer exists.")
    p = conn.execute("select min_gpa from app.programme where id = %s", [r["programme_id"]]).fetchone()
    if p["min_gpa"] is not None:
        raise api_error(409, "rule_exists", "The programme already has a minimum grade rule. Remove this one.")
    minimum = r["min_value"]
    if minimum is None:
        raise api_error(422, "no_minimum", "This rule has no minimum to move.")
    scale = "4" if minimum <= 4 else "10" if minimum <= 10 else "100"
    update_row(conn, "programme", r["programme_id"], user_id, {"min_gpa": minimum, "gpa_scale": scale})
    conn.execute("delete from app.programme_requirement where id = %s and user_id = %s", [requirement_id, user_id])
    return r["programme_id"]

