"""The activity feed: what changed, including what the app did on its own."""

from uuid import UUID

from ..db import Conn
from ..schemas_planner import ActivityOut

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


def recent(conn: Conn, user_id: UUID, programme_id: UUID | None = None, limit: int = 40) -> list[ActivityOut]:
    rows = conn.execute(
        "select id, action, detail, created_at from app.activity_log where user_id = %s "
        "and (action like 'auto.%%' or action in ('offer.answered', 'programme.moved', 'programme.created', "
        "'application.status', 'document.uploaded', 'document.replaced', 'document.deleted', 'expense.created')) "
        "and (%s::text is null or detail->>'programme_id' = %s or detail->>'programme' = %s) "
        "order by created_at desc limit %s",
        [user_id, str(programme_id) if programme_id else None, str(programme_id) if programme_id else None,
         str(programme_id) if programme_id else None, limit],
    ).fetchall()
    out = []
    for r in rows:
        detail = r["detail"] or {}
        pid = detail.get("programme_id") or detail.get("programme")
        out.append(ActivityOut(
            id=r["id"], action=r["action"], message=detail.get("message") or _PLAIN.get(r["action"], r["action"]),
            created_at=r["created_at"], programme_id=UUID(pid) if pid else None,
            automatic=r["action"].startswith("auto."),
        ))
    return out
