"""Tasks, the calendar, reminders and the dashboard summary."""

from datetime import date, datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Request, Response

from .. import clock
from ..deps import User, UserDb
from ..errors import api_error
from ..schemas_planner import ActivityOut, CalendarItem, Category, Reminder, Summary, TaskIn, TaskOut
from ..services import account, downloads, feed, planner, tasks
from .universities import facts_for

router = APIRouter(tags=["planner"])

MAX_RANGE_DAYS = 400


@router.get("/tasks")
def list_tasks(user: User, db: UserDb) -> list[TaskOut]:
    country = account.active_country(db, user.id)
    return [t for t in tasks.list_tasks(db, user.id, with_evidence=True) if t.country in (None, country)]


@router.post("/tasks", status_code=201)
def add_task(data: TaskIn, user: User, db: UserDb) -> TaskOut:
    return tasks.create_task(db, user.id, data)


@router.patch("/tasks/{task_id}")
def edit_task(task_id: UUID, data: TaskIn, user: User, db: UserDb) -> TaskOut:
    return tasks.update_task(db, user.id, task_id, data)


@router.delete("/tasks/{task_id}", status_code=204)
def remove_task(task_id: UUID, user: User, db: UserDb) -> None:
    tasks.delete_task(db, user.id, task_id)


@router.post("/tasks/{task_id}/complete")
def complete_task(task_id: UUID, user: User, db: UserDb) -> TaskOut:
    return tasks.complete_task(db, user.id, task_id)


@router.post("/tasks/{task_id}/reopen")
def reopen_task(task_id: UUID, user: User, db: UserDb) -> TaskOut:
    return tasks.reopen_task(db, user.id, task_id)


@router.get("/calendar")
def calendar(
    user: User,
    db: UserDb,
    start: date,
    end: date,
    university_id: UUID | None = None,
    application_id: UUID | None = None,
    category: Category | None = None,
) -> list[CalendarItem]:
    if end < start or (end - start).days > MAX_RANGE_DAYS:
        raise api_error(422, "bad_range", "Ask for a range of up to about a year.")
    return planner.calendar_items(
        db, user.id, start, end, country=account.active_country(db, user.id), university_id=university_id,
        application_id=application_id, category=category,
    )


@router.get("/calendar.ics", response_class=Response, responses={200: {"content": {"text/calendar": {}}}})
def calendar_file(user: User, db: UserDb) -> Response:
    """The last month and the next two years, for another calendar app."""
    today = clock.today()
    items = planner.calendar_items(
        db, user.id, today - timedelta(days=30), today + timedelta(days=730),
        country=account.active_country(db, user.id),
    )
    return Response(
        downloads.calendar([i for i in items if not i.done]), media_type="text/calendar",
        headers={"Content-Disposition": 'attachment; filename="departure.ics"'},
    )


@router.get("/calendar/reminders")
def reminders(user: User, db: UserDb) -> list[Reminder]:
    return tasks.due_reminders(db, user.id, datetime.now(timezone.utc))


@router.get("/planner/summary")
def summary(request: Request, user: User, db: UserDb) -> Summary:
    return planner.summary(db, user.id, facts_for(request, db, user), clock.today())



@router.get("/activity")
def activity(user: User, db: UserDb, programme_id: UUID | None = None) -> list[ActivityOut]:
    return feed.recent(db, user.id, programme_id)
