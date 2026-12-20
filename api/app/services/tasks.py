"""Tasks: recurrence, dependencies, reminders and backward timelines."""

import calendar
from datetime import date, datetime, time, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .. import clock
from ..db import Conn
from ..errors import api_error
from ..schemas_planner import Reminder, TaskIn, TaskOut
from .profile import insert_row, update_row

# Reminders for a task without a time count from this hour.
DEFAULT_HOUR = time(9, 0)
# How long a missed reminder keeps showing.
OVERDUE_DAYS = 7

# Steps counted back from the deadline: (days before, title, category, template key).
TIMELINE = [
    (60, "Confirm requirements against the official page", "application", "confirm"),
    (49, "Ask recommenders for letters", "lor", "lor"),
    (35, "Draft the statement of purpose", "document", "sop"),
    (21, "Attach every required document", "document", "documents"),
    (14, "Final review of the whole application", "application", "review"),
    (7, "Pay the application fee", "fee", "fee"),
    (0, "Submit the application", "application", "deadline"),
]
# Each step waits for the one before it that matters.
TIMELINE_CHAIN = {"review": "documents", "fee": "review", "deadline": "fee"}


def valid_timezone(name: str) -> str:
    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        raise api_error(422, "bad_timezone", "That time zone is not known.") from None
    return name


def next_date(current: date, recurrence: str, day: int | None = None) -> date:
    if recurrence == "daily":
        return current + timedelta(days=1)
    if recurrence == "weekly":
        return current + timedelta(days=7)
    year, month = (current.year + (current.month // 12), current.month % 12 + 1)
    return date(year, month, min(day or current.day, calendar.monthrange(year, month)[1]))


# Reading ------------------------------------------------------------------------------


# Timeline steps the app can judge from other records. The rest ("review") stay manual.
AUTO_KEYS = ("confirm", "lor", "sop", "documents", "fee", "deadline")
SETTLED = ("submitted", "under_review", "decision", "enrolled", "archived")
STALE_DAYS = 180


def evidence(conn: Conn, user_id: UUID, application_id: UUID, key: str) -> str | None:
    """Why a timeline step is not done yet, in plain words; None when the work is done."""
    q = conn.execute
    if key == "confirm":
        reqs = q(
            "select r.verified_on, p.recheck from app.programme_requirement r "
            "join app.application a on a.programme_id = r.programme_id "
            "join app.programme p on p.id = a.programme_id where a.id = %s and a.user_id = %s",
            [application_id, user_id],
        ).fetchall()
        if not reqs:
            return "No requirements are entered yet."
        if reqs[0]["recheck"]:
            return "The programme is flagged for a recheck."
        old = [r for r in reqs if r["verified_on"] is None or (clock.today() - r["verified_on"]).days > STALE_DAYS]
        return f"{len(old)} requirement{'s were' if len(old) != 1 else ' was'} not checked in the last six months." if old else None
    if key == "lor":
        letters = q(
            "select status from app.recommender where application_id = %s and user_id = %s and status <> 'declined'",
            [application_id, user_id],
        ).fetchall()
        if not letters:
            return "No recommenders are added yet."
        waiting = sum(1 for x in letters if x["status"] == "to_ask")
        return f"{waiting} letter{'s' if waiting != 1 else ''} not asked for yet." if waiting else None
    if key == "sop":
        item = q(
            "select status from app.application_document where application_id = %s and kind = 'sop' and user_id = %s",
            [application_id, user_id],
        ).fetchone()
        if not item:
            return "The statement of purpose is not on the checklist."
        return "The statement of purpose is not started." if item["status"] == "not_started" else None
    if key == "documents":
        items = q(
            "select status from app.application_document where application_id = %s and user_id = %s and required",
            [application_id, user_id],
        ).fetchall()
        if not items:
            return "The checklist is empty."
        open_ = sum(1 for x in items if x["status"] != "final")
        return f"{open_} document{'s are' if open_ != 1 else ' is'} not final yet." if open_ else None
    if key == "fee":
        row = q(
            "select a.fee_status, a.fee_amount, exists (select 1 from app.expense e where e.application_id = a.id "
            "and e.category = 'application_fee' and e.status = 'paid') as paid from app.application a "
            "where a.id = %s and a.user_id = %s",
            [application_id, user_id],
        ).fetchone()
        if row["fee_status"] in ("paid", "waived") or row["paid"]:
            return None
        return "The application fee is not paid." if row["fee_amount"] is not None else "No fee is recorded; enter it or mark it waived."
    if key == "deadline":
        status = q("select status from app.application where id = %s and user_id = %s", [application_id, user_id]).fetchone()["status"]
        return None if status in SETTLED else "The application is not submitted."
    return None


def list_tasks(
    conn: Conn, user_id: UUID, task_id: UUID | None = None, application_id: UUID | None = None,
    with_evidence: bool = False,
) -> list[TaskOut]:
    rows = conn.execute(
        """
        select t.*, u.country, p.id as programme_id, u.name || ' · ' || p.name as programme
        from app.task t
        left join app.application a on a.id = t.application_id
        left join app.programme p on p.id = a.programme_id
        left join app.university u on u.id = p.university_id
        where t.user_id = %s and (%s::uuid is null or t.id = %s)
          and (%s::uuid is null or t.application_id = %s)
        order by t.done, t.due_date, t.due_time nulls last, t.created_at
        """,
        [user_id, task_id, task_id, application_id, application_id],
    ).fetchall()
    links = conn.execute(
        "select d.task_id, d.depends_on_id, w.title, w.done from app.task_dependency d "
        "join app.task w on w.id = d.depends_on_id where d.user_id = %s",
        [user_id],
    ).fetchall()
    out = []
    for r in rows:
        mine = [link for link in links if link["task_id"] == r["id"]]
        out.append(
            TaskOut(
                **{k: r[k] for k in TaskOut.model_fields if k in r and k not in ("depends_on", "blocked_by")},
                depends_on=[link["depends_on_id"] for link in mine],
                blocked_by=[link["title"] for link in mine if not link["done"]],
                evidence=(
                    evidence(conn, user_id, r["application_id"], r["template_key"])
                    if with_evidence and not r["done"] and r["application_id"] and r["template_key"] in AUTO_KEYS
                    else None
                ),
            )
        )
    return out


def get_task(conn: Conn, user_id: UUID, task_id: UUID) -> TaskOut:
    found = list_tasks(conn, user_id, task_id=task_id, with_evidence=True)
    if not found:
        raise api_error(404, "task_not_found", "That task no longer exists.")
    return found[0]


# Writing ------------------------------------------------------------------------------


def _check_application(conn: Conn, user_id: UUID, application_id: UUID | None) -> None:
    if application_id and not conn.execute(
        "select 1 from app.application where id = %s and user_id = %s", [application_id, user_id]
    ).fetchone():
        raise api_error(404, "application_not_found", "That application no longer exists.")


def _set_dependencies(conn: Conn, user_id: UUID, task_id: UUID, depends_on: list[UUID]) -> None:
    wanted = set(depends_on)
    if task_id in wanted:
        raise api_error(422, "bad_dependency", "A task cannot wait for itself.")
    if wanted:
        found = conn.execute(
            "select id from app.task where user_id = %s and id = any(%s)", [user_id, list(wanted)]
        ).fetchall()
        if len(found) != len(wanted):
            raise api_error(404, "task_not_found", "A task you depend on no longer exists.")
        # Following the chain from each one must never come back to this task.
        pending, seen = list(wanted), set()
        while pending:
            current = pending.pop()
            if current in seen:
                continue
            seen.add(current)
            for row in conn.execute(
                "select depends_on_id from app.task_dependency where task_id = %s", [current]
            ).fetchall():
                if row["depends_on_id"] == task_id:
                    raise api_error(422, "dependency_loop", "Those tasks would wait for each other.")
                pending.append(row["depends_on_id"])
    conn.execute("delete from app.task_dependency where task_id = %s and user_id = %s", [task_id, user_id])
    for dep in wanted:
        insert_row(conn, "task_dependency", {"user_id": user_id, "task_id": task_id, "depends_on_id": dep})


def create_task(conn: Conn, user_id: UUID, data: TaskIn, template_key: str | None = None) -> TaskOut:
    if not data.title or not data.due_date:
        raise api_error(422, "task_incomplete", "A task needs a title and a date.")
    _check_application(conn, user_id, data.application_id)
    if data.recurrence_until and (data.recurrence or "none") != "none" and data.recurrence_until < data.due_date:
        raise api_error(422, "bad_recurrence", "Repeat until cannot be before the task's date.")
    values = {
        "user_id": user_id,
        "application_id": data.application_id,
        "title": data.title,
        "notes": data.notes,
        "due_date": data.due_date,
        "due_time": data.due_time,
        "timezone": valid_timezone(data.timezone or "UTC"),
        "remind_minutes": data.remind_minutes,
        "priority": data.priority or "normal",
        "category": data.category or "other",
        "recurrence": data.recurrence or "none",
        "recurrence_until": data.recurrence_until,
        "template_key": template_key,
    }
    row = insert_row(conn, "task", values)
    _set_dependencies(conn, user_id, row["id"], data.depends_on or [])
    return get_task(conn, user_id, row["id"])


def update_task(conn: Conn, user_id: UUID, task_id: UUID, data: TaskIn) -> TaskOut:
    current = get_task(conn, user_id, task_id)
    changed = data.model_fields_set
    values = {}
    for name in (
        "title", "notes", "due_date", "due_time", "remind_minutes", "priority", "category",
        "recurrence", "recurrence_until", "application_id",
    ):
        if name in changed:
            value = getattr(data, name)
            if value is None and name in ("title", "due_date", "priority", "category", "recurrence"):
                raise api_error(422, "task_incomplete", f"{name.replace('_', ' ').capitalize()} cannot be empty.")
            values[name] = value
    if "timezone" in changed:
        values["timezone"] = valid_timezone(data.timezone or "UTC")
    if "application_id" in values:
        _check_application(conn, user_id, values["application_id"])
    start = values.get("due_date", current.due_date)
    until = values.get("recurrence_until", current.recurrence_until)
    if until and values.get("recurrence", current.recurrence) != "none" and until < start:
        raise api_error(422, "bad_recurrence", "Repeat until cannot be before the task's date.")
    # A date moved by hand starts a new monthly rhythm.
    if "due_date" in values and values["due_date"] != current.due_date:
        values["recur_day"] = None
    update_row(conn, "task", task_id, user_id, values)
    if "depends_on" in changed:
        _set_dependencies(conn, user_id, task_id, data.depends_on or [])
    return get_task(conn, user_id, task_id)


def delete_task(conn: Conn, user_id: UUID, task_id: UUID) -> None:
    deleted = conn.execute(
        "delete from app.task where id = %s and user_id = %s returning id", [task_id, user_id]
    ).fetchone()
    if not deleted:
        raise api_error(404, "task_not_found", "That task no longer exists.")


def complete_task(conn: Conn, user_id: UUID, task_id: UUID) -> TaskOut:
    task = get_task(conn, user_id, task_id)
    if task.blocked_by:
        raise api_error(
            409, "task_blocked", "Finish this first: " + "; ".join(task.blocked_by) + "."
        )
    if task.done:
        return task
    conn.execute(
        "update app.task set done = true, done_at = now(), auto_done = false, auto_hold = false "
        "where id = %s and user_id = %s",
        [task_id, user_id],
    )
    if task.recurrence != "none":
        series = conn.execute(
            "select t.recur_day, exists (select 1 from app.task n where n.id = t.next_task_id and n.user_id = t.user_id) "
            "as made from app.task t where t.id = %s", [task_id]
        ).fetchone()
        day = series["recur_day"] or task.due_date.day
        following = next_date(task.due_date, task.recurrence, day)
        # Reopening and finishing again must not make the same occurrence twice.
        if not series["made"] and (task.recurrence_until is None or following <= task.recurrence_until):
            made = insert_row(
                conn,
                "task",
                {
                    "user_id": user_id, "application_id": task.application_id, "title": task.title,
                    "notes": task.notes, "due_date": following, "due_time": task.due_time,
                    "timezone": task.timezone, "remind_minutes": task.remind_minutes,
                    "priority": task.priority, "category": task.category,
                    "recurrence": task.recurrence, "recurrence_until": task.recurrence_until,
                    "recur_day": day,
                },
            )
            conn.execute(
                "update app.task set next_task_id = %s where id = %s and user_id = %s", [made["id"], task_id, user_id]
            )
    return get_task(conn, user_id, task_id)


def reopen_task(conn: Conn, user_id: UUID, task_id: UUID) -> TaskOut:
    task = get_task(conn, user_id, task_id)
    # An automatic task the owner reopens stays open until what it depends on changes.
    conn.execute(
        "update app.task set done = false, done_at = null, auto_done = false, auto_hold = %s "
        "where id = %s and user_id = %s",
        [task.auto_done, task_id, user_id],
    )
    return get_task(conn, user_id, task_id)


def make_timeline(
    conn: Conn, user_id: UUID, application_id: UUID, deadline: date, today: date, full: bool,
) -> tuple[int, int]:
    """Tasks counted back from the deadline. Steps that already passed, or exist, are skipped."""
    made: dict[str, UUID] = {}
    created = skipped = 0
    for days, title, category, key in TIMELINE:
        if not full and key != "deadline":
            continue
        due = deadline - timedelta(days=days)
        existing = conn.execute(
            "select id from app.task where application_id = %s and template_key = %s",
            [application_id, key],
        ).fetchone()
        if existing:
            made[key] = existing["id"]
            skipped += 1
            continue
        if due < today and key != "deadline":
            skipped += 1
            continue
        row = insert_row(
            conn,
            "task",
            {
                "user_id": user_id, "application_id": application_id,
                "title": title,
                "due_date": due, "category": category, "template_key": key,
                "priority": "high" if key in ("deadline", "fee") else "normal",
            },
        )
        made[key] = row["id"]
        created += 1
        needs = TIMELINE_CHAIN.get(key) if full else None
        if needs and needs in made:
            insert_row(conn, "task_dependency", {"user_id": user_id, "task_id": row["id"], "depends_on_id": made[needs]})
    return created, skipped


# Reminders ----------------------------------------------------------------------------


def due_reminders(conn: Conn, user_id: UUID, now: datetime) -> list[Reminder]:
    """Open tasks whose reminder time has come. One that is overdue stays for a week."""
    out = []
    rows = conn.execute(
        "select id, title, due_date, due_time, timezone, remind_minutes from app.task "
        "where user_id = %s and not done and remind_minutes is not null "
        "and due_date between %s and %s order by due_date, due_time nulls last",
        [user_id, now.date() - timedelta(days=OVERDUE_DAYS), now.date() + timedelta(days=70)],
    ).fetchall()
    for r in rows:
        zone = ZoneInfo(r["timezone"])
        due = datetime.combine(r["due_date"], r["due_time"] or DEFAULT_HOUR, zone)
        end = due if r["due_time"] else datetime.combine(r["due_date"], time(23, 59), zone)
        remind_at = due - timedelta(minutes=r["remind_minutes"])
        if remind_at <= now < end + timedelta(days=OVERDUE_DAYS):
            out.append(
                Reminder(
                    task_id=r["id"], title=r["title"], due_date=r["due_date"],
                    due_time=r["due_time"], timezone=r["timezone"], remind_at=remind_at,
                )
            )
    return out
