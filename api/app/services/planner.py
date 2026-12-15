"""The calendar and the dashboard summary, assembled from programmes, offers, tests and tasks."""

from datetime import date, timedelta
from uuid import UUID

from ..db import Conn
from ..schemas_planner import Attention, CalendarItem, StageCount, STAGES, Summary
from . import tasks, universities
from .eligibility import Facts

SOON = 14


def calendar_items(
    conn: Conn, user_id: UUID, start: date, end: date, *, country: str | None = None,
    university_id: UUID | None = None, application_id: UUID | None = None, category: str | None = None,
) -> list[CalendarItem]:
    items: list[CalendarItem] = []

    for t in tasks.list_tasks(conn, user_id):
        if not start <= t.due_date <= end:
            continue
        items.append(CalendarItem(
            key=f"task:{t.id}", kind="task", title=t.title, subtitle=t.programme, date=t.due_date,
            time=t.due_time, timezone=t.timezone, category=t.category, priority=t.priority,
            done=t.done, blocked=bool(t.blocked_by), task_id=t.id, programme_id=None, country=None,
            to="/calendar",
        ))
    # Attach the programme and country to tasks linked to an application.
    links = {
        r["id"]: r for r in conn.execute(
            "select t.id, a.id as application_id, p.id as programme_id, u.id as university_id, u.country "
            "from app.task t join app.application a on a.id = t.application_id "
            "join app.programme p on p.id = a.programme_id join app.university u on u.id = p.university_id "
            "where t.user_id = %s", [user_id]).fetchall()
    }
    kept = []
    for item in items:
        link = links.get(item.task_id)
        if link:
            item = item.model_copy(update={"programme_id": link["programme_id"], "country": link["country"]})
        if country and item.country and item.country != country:
            continue
        if application_id and (not link or link["application_id"] != application_id):
            continue
        if university_id and (not link or link["university_id"] != university_id):
            continue
        kept.append(item)
    items = kept

    extra_dates = [(c, label) for c, label in universities._KEY_DATES if c != "deadline"]
    window = " or ".join(f"p.{c} between %s and %s" for c in ["deadline", "opens_on", *[c for c, _ in extra_dates]])
    for r in conn.execute(
        universities._SELECT + f" and p.accepted and ({window})",  # noqa: S608
        [user_id, *[d for _ in range(2 + len(extra_dates)) for d in (start, end)]],
    ).fetchall():
        if country and r["country"] != country:
            continue
        if university_id and r["university_id"] != university_id:
            continue
        if application_id and r["application_id"] != application_id:
            continue
        base = dict(subtitle=r["university_name"], time=None, timezone=None, category="application",
                    done=False, blocked=False, task_id=None, programme_id=r["id"], country=r["country"],
                    to=f"/universities/{r['id']}")
        if r["deadline"] and start <= r["deadline"] <= end:
            items.append(CalendarItem(key=f"deadline:{r['id']}", kind="deadline", title=f"Deadline: {r['name']}",
                                      date=r["deadline"], priority="high", **{**base, "done": r["status"] in universities.SETTLED}))
        if r["opens_on"] and start <= r["opens_on"] <= end:
            items.append(CalendarItem(key=f"opens:{r['id']}", kind="opens", title=f"Applications open: {r['name']}",
                                      date=r["opens_on"], priority="normal", **base))
        for column, label in extra_dates:
            if r[column] and start <= r[column] <= end:
                category = {"lor_deadline": "lor", "test_score_deadline": "test", "document_deadline": "document"}.get(column, "application")
                items.append(CalendarItem(key=f"{column}:{r['id']}", kind="deadline", title=f"{label}: {r['name']}",
                                          date=r[column], priority="normal", **{**base, "category": category}))
    if not university_id:
        for f in conn.execute(
            "select f.id, f.name, f.deadline, f.status, p.id as programme_id, p.name as programme, u.country, "
            "a.id as application_id from app.funding f join app.programme p on p.id = f.programme_id "
            "join app.university u on u.id = p.university_id join app.application a on a.programme_id = p.id "
            "where f.user_id = %s and f.deadline between %s and %s", [user_id, start, end]).fetchall():
            if (country and f["country"] != country) or (application_id and f["application_id"] != application_id):
                continue
            items.append(CalendarItem(
                key=f"funding:{f['id']}", kind="deadline", title=f"Funding deadline: {f['name']}", subtitle=f["programme"],
                date=f["deadline"], time=None, timezone=None, category="application", priority="normal",
                done=f["status"] in ("applied", "awarded", "rejected"), blocked=False, task_id=None,
                programme_id=f["programme_id"], country=f["country"], to=f"/universities/{f['programme_id']}"))

    if not application_id and not university_id:
        for o in conn.execute(
            "select o.id, o.response_deadline, o.response, p.id as programme_id, p.name, u.country "
            "from app.offer o join app.application a on a.id = o.application_id "
            "join app.programme p on p.id = a.programme_id join app.university u on u.id = p.university_id "
            "where o.user_id = %s and o.response_deadline between %s and %s", [user_id, start, end]).fetchall():
            if country and o["country"] != country:
                continue
            items.append(CalendarItem(
                key=f"offer:{o['id']}", kind="offer", title=f"Reply to offer: {o['name']}", subtitle=None,
                date=o["response_deadline"], time=None, timezone=None, category="application", priority="high",
                done=o["response"] != "pending", blocked=False, task_id=None, programme_id=o["programme_id"],
                country=o["country"], to=f"/universities/{o['programme_id']}"))
        for t in conn.execute(
            "select id, name, test_date, expiry_date from app.test_record where user_id = %s "
            "and (test_date between %s and %s or expiry_date between %s and %s)",
            [user_id, start, end, start, end]).fetchall():
            for field, verb in (("test_date", "Test"), ("expiry_date", "Result expires")):
                if t[field] and start <= t[field] <= end:
                    items.append(CalendarItem(
                        key=f"test:{t['id']}:{field}", kind="test", title=f"{verb}: {t['name']}", subtitle=None,
                        date=t[field], time=None, timezone=None, category="test", priority="normal",
                        done=field == "test_date" and t[field] < date.today(), blocked=False, task_id=None,
                        programme_id=None, country=None, to="/profile/tests"))

    if not application_id and not university_id:
        for e in conn.execute(
            "select id, title, expense_date, status, amount, currency, country from app.expense "
            "where user_id = %s and status in ('due', 'planned') and expense_date between %s and %s",
            [user_id, start, end],
        ).fetchall():
            if country and e["country"] not in (country, None):
                continue
            amount = f"{e['amount']:,.0f} {e['currency']}" if e["amount"] is not None else "amount not entered"
            items.append(CalendarItem(
                key=f"expense:{e['id']}", kind="expense", title=f"Pay: {e['title']}", subtitle=amount,
                date=e["expense_date"], time=None, timezone=None, category="fee",
                priority="high" if e["status"] == "due" else "normal", done=False, blocked=False,
                task_id=None, programme_id=None, country=e["country"], to="/finance/expenses"))

    if category:
        items = [i for i in items if i.category == category]
    items.sort(key=lambda i: (i.date, i.time is None, i.time or date.min, i.title))
    return items


def summary(conn: Conn, user_id: UUID, facts: Facts, today: date) -> Summary:
    programmes, pending = universities.list_programmes(conn, user_id, facts, today, None)
    live = [p for p in programmes if p.accepted]

    pipeline = []
    for stage in STAGES:
        mine = [p for p in live if p.status == stage]
        upcoming = [p.deadline for p in mine if p.deadline and p.deadline >= today]
        pipeline.append(StageCount(status=stage, count=len(mine), next_deadline=min(upcoming, default=None)))

    horizon = today + timedelta(days=90)
    upcoming = [i for i in calendar_items(conn, user_id, today, horizon) if not i.done]

    attention: list[Attention] = []
    for t in tasks.list_tasks(conn, user_id):
        if not t.done and t.due_date < today:
            attention.append(Attention(
                key=f"overdue:{t.id}", kind="clock", title=f"Overdue: {t.title}",
                detail=f"Was due {t.due_date:%d %b %Y}.", to="/calendar", action="Open calendar"))
    for p in live:
        if p.status in universities.SETTLED:
            continue
        where = f"{p.university.name} · {p.name}"
        if p.days_left is not None and 0 <= p.days_left <= SOON:
            attention.append(Attention(
                key=f"soon:{p.id}", kind="clock", title=f"{where} is due in {p.days_left} days",
                detail=f"Status: {p.status.replace('_', ' ')}.", to=f"/universities/{p.id}", action="Open programme"))
        elif p.days_left is not None and p.days_left < 0:
            attention.append(Attention(
                key=f"late:{p.id}", kind="warning", title=f"{where}: deadline has passed",
                detail="Update the status or archive it.", to=f"/universities/{p.id}", action="Open programme"))
        if p.recheck:
            attention.append(Attention(
                key=f"recheck:{p.id}", kind="warning", title=f"{where}: recheck requirements",
                detail="You flagged the source as possibly out of date.", to=f"/universities/{p.id}", action="Review"))
    for o in conn.execute(
        "select o.id, o.response_deadline, p.id as programme_id, p.name from app.offer o "
        "join app.application a on a.id = o.application_id join app.programme p on p.id = a.programme_id "
        "where o.user_id = %s and o.response = 'pending' and o.decision = 'admitted' "
        "and o.response_deadline is not null and o.response_deadline <= %s", [user_id, today + timedelta(days=SOON)]).fetchall():
        attention.append(Attention(
            key=f"offer:{o['id']}", kind="clock", title=f"Reply to the offer from {o['name']}",
            detail=f"Answer by {o['response_deadline']:%d %b %Y}.", to=f"/universities/{o['programme_id']}", action="Open offer"))
    for e in conn.execute(
        "select id, title, expense_date from app.expense where user_id = %s "
        "and status in ('due', 'planned') and expense_date < %s order by expense_date",
        [user_id, today],
    ).fetchall():
        attention.append(Attention(
            key=f"unpaid:{e['id']}", kind="clock", title=f"Payment overdue: {e['title']}",
            detail=f"Was due {e['expense_date']:%d %b %Y}.", to="/finance/expenses", action="Open expenses"))
    if pending:
        attention.append(Attention(
            key="pending", kind="setup", title=f"{pending} programme{'s' if pending != 1 else ''} waiting from research",
            detail="Accept or remove them.", to="/universities?pending=1", action="Review"))

    open_tasks = sum(1 for t in tasks.list_tasks(conn, user_id) if not t.done)
    return Summary(pipeline=pipeline, upcoming=upcoming, attention=attention, open_tasks=open_tasks)

