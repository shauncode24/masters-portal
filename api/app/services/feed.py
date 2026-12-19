"""The activity feed: what changed, including what the app did on its own."""

from uuid import UUID

from ..db import Conn
from ..schemas_planner import ActivityOut
from . import account

_PLAIN = {
    "programme.created": "Added a programme.",
    "programme.deleted": "Removed a programme.",
    "application.status": "Changed the stage of an application.",
    "document.uploaded": "Uploaded a file.",
    "document.replaced": "Replaced a file.",
    "document.deleted": "Deleted a file.",
    "expense.created": "Added an expense.",
    "expense.deleted": "Deleted an expense.",
    "extraction.confirmed": "Confirmed values read from a document.",
}


def _message(action: str, detail: dict) -> str:
    if detail.get("message"):
        return detail["message"]
    text = _PLAIN.get(action, action)
    # "Uploaded a file: marksheet.pdf."
    return f"{text[:-1]}: {detail['name']}" if detail.get("name") else text


def recent(conn: Conn, user_id: UUID, programme_id: UUID | None = None, limit: int = 40) -> list[ActivityOut]:
    country = account.active_country(conn, user_id)
    alive = {
        str(r["id"]): r["country"] for r in conn.execute(
            "select p.id, u.country from app.programme p join app.university u on u.id = p.university_id "
            "where p.user_id = %s", [user_id]
        ).fetchall()
    }
    rows = conn.execute(
        "select id, action, detail, created_at from app.activity_log where user_id = %s "
        "and (action like 'auto.%%' or action in ('offer.answered', 'programme.moved', 'programme.created', "
        "'application.status', 'document.uploaded', 'document.replaced', 'document.deleted', 'expense.created', 'copilot.added')) "
        "and (%s::text is null or detail->>'programme_id' = %s or detail->>'programme' = %s) "
        "and coalesce(detail->>'country', %s) = %s "
        "order by created_at desc limit %s",
        [user_id, str(programme_id) if programme_id else None, str(programme_id) if programme_id else None,
         str(programme_id) if programme_id else None, country, country, limit * 2],
    ).fetchall()
    out = []
    for r in rows:
        detail = r["detail"] or {}
        pid = detail.get("programme_id") or detail.get("programme")
        if pid and alive.get(pid, country) != country:
            continue
        # No link to a programme that has since been removed.
        pid = pid if pid in alive else None
        out.append(ActivityOut(
            id=r["id"], action=r["action"], message=_message(r["action"], detail),
            created_at=r["created_at"], programme_id=UUID(pid) if pid else None,
            automatic=r["action"].startswith("auto."),
        ))
    return out[:limit]
