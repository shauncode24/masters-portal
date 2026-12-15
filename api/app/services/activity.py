from uuid import UUID

from psycopg.types.json import Jsonb

from ..db import Conn


def log(
    conn: Conn, user_id: UUID, action: str, detail: dict | None = None, job_id: UUID | None = None
) -> None:
    conn.execute(
        "insert into app.activity_log (user_id, action, detail, job_id) values (%s, %s, %s, %s)",
        [user_id, action, Jsonb(detail or {}), job_id],
    )
