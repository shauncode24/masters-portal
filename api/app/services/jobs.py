from uuid import UUID

from psycopg.types.json import Jsonb

from ..db import Conn
from ..schemas import Job

_COLUMNS = "id, kind, status, progress, error, created_at, updated_at"


def get_job(conn: Conn, user_id: UUID, job_id: UUID) -> Job | None:
    row = conn.execute(
        f"select {_COLUMNS} from app.job where id = %s and user_id = %s", [job_id, user_id]
    ).fetchone()
    return Job(**row) if row else None


def latest_job(conn: Conn, user_id: UUID, kind: str) -> Job | None:
    row = conn.execute(
        f"select {_COLUMNS} from app.job where user_id = %s and kind = %s "
        "order by created_at desc limit 1",
        [user_id, kind],
    ).fetchone()
    return Job(**row) if row else None


def enqueue_once(conn: Conn, user_id: UUID, kind: str, payload: dict | None = None) -> Job:
    """Queue a job, or return the one of this kind that is already waiting or running."""
    # Serialises double clicks from the same user.
    conn.execute("select pg_advisory_xact_lock(hashtext(%s))", [f"job:{kind}:{user_id}"])
    existing = latest_job(conn, user_id, kind)
    if existing and existing.status in ("queued", "running"):
        return existing
    return enqueue(conn, user_id, kind, payload)


def enqueue(conn: Conn, user_id: UUID, kind: str, payload: dict | None = None) -> Job:
    row = conn.execute(
        f"insert into app.job (user_id, kind, payload) values (%s, %s, %s) returning {_COLUMNS}",
        [user_id, kind, Jsonb(payload or {})],
    ).fetchone()
    return Job(**row)
