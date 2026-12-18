from uuid import UUID

from psycopg.types.json import Jsonb

from ..db import Conn


def log(
    conn: Conn, user_id: UUID, action: str, detail: dict | None = None, job_id: UUID | None = None
) -> None:
    # The country the toggle was on, so the feed never shows one country's changes in the other.
    conn.execute(
        "insert into app.activity_log (user_id, action, detail, job_id) values (%s, %s, "
        "jsonb_build_object('country', coalesce((select preferences->>'country' from app.user_profile "
        "where user_id = %s), 'us')) || %s, %s)",
        [user_id, action, user_id, Jsonb(detail or {}), job_id],
    )
