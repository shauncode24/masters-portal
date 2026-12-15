"""Where each value came from, and whether extraction may replace it."""

from uuid import UUID

from ..db import Conn


def load(conn: Conn, user_id: UUID) -> list[dict]:
    return conn.execute(
        "select record_type, record_id, field, source, confirmed, document_id, page, valid "
        "from app.field_provenance where user_id = %s",
        [user_id],
    ).fetchall()


def mark_manual(conn: Conn, user_id: UUID, record_type: str, record_id: UUID, fields: list[str]):
    """The user wrote or cleared these. An extracted value they changed reads as confirmed."""
    for field in fields:
        conn.execute(
            """
            insert into app.field_provenance
              (user_id, record_type, record_id, field, source, confirmed)
            values (%s, %s, %s, %s, 'manual', true)
            on conflict (user_id, record_type, record_id, field)
            do update set source = 'manual', confirmed = true, valid = true
            """,
            [user_id, record_type, record_id, field],
        )


def mark_extracted(
    conn: Conn,
    user_id: UUID,
    record_type: str,
    record_id: UUID,
    field: str,
    document_id: UUID,
    page: int,
    confidence: float | None,
    valid: bool,
) -> None:
    conn.execute(
        """
        insert into app.field_provenance
          (user_id, record_type, record_id, field, source, document_id, page, confidence, valid)
        values (%s, %s, %s, %s, 'extracted', %s, %s, %s, %s)
        on conflict (user_id, record_type, record_id, field) do update set
          source = 'extracted', confirmed = false, document_id = excluded.document_id,
          page = excluded.page, confidence = excluded.confidence, valid = excluded.valid
        """,
        [user_id, record_type, record_id, field, document_id, page, confidence, valid],
    )


def is_locked(conn: Conn, user_id: UUID, record_type: str, record_id: UUID, field: str, current):
    """Extraction may fill an empty field or refresh its own unconfirmed value, nothing else."""
    row = conn.execute(
        "select source, confirmed from app.field_provenance "
        "where user_id = %s and record_type = %s and record_id = %s and field = %s",
        [user_id, record_type, record_id, field],
    ).fetchone()
    if row is None:
        return current not in (None, "", [])
    return row["confirmed"] or row["source"] != "extracted"


def confirm(conn: Conn, user_id: UUID, record_type: str, record_id: UUID) -> int:
    return conn.execute(
        "update app.field_provenance set confirmed = true "
        "where user_id = %s and record_type = %s and record_id = %s and not confirmed",
        [user_id, record_type, record_id],
    ).rowcount


def forget(conn: Conn, user_id: UUID, record_type: str, record_ids: list[UUID]) -> None:
    conn.execute(
        "delete from app.field_provenance "
        "where user_id = %s and record_type = %s and record_id = any(%s)",
        [user_id, record_type, record_ids],
    )
