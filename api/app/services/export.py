"""Self-service export of everything the app holds about one user."""

from collections.abc import Callable
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from psycopg import sql

from ..db import Conn, Database

# Every user-owned table, with the columns left out of its export.
# A test fails if a table with a user_id column is missing here.
USER_TABLES: dict[str, set[str]] = {
    "user_profile": set(),
    "role": set(),
    "consent": set(),
    "usage_counter": set(),
    # `result` would nest earlier exports inside the new one.
    "job": {"result", "locked_by", "locked_until"},
    "activity_log": set(),
}


def _json_safe(value):
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, (UUID, Decimal)):
        return str(value)
    return value


def _rows(conn: Conn, table: str, omit: set[str], user_id: UUID) -> list[dict]:
    query = sql.SQL("select * from app.{} where user_id = %s order by created_at").format(
        sql.Identifier(table)
    )
    return [
        {column: _json_safe(value) for column, value in row.items() if column not in omit}
        for row in conn.execute(query, [user_id])
    ]


def build_export(database: Database, user_id: UUID, progress: Callable[[int], None]) -> dict:
    tables: dict[str, list[dict]] = {}
    for index, (table, omit) in enumerate(USER_TABLES.items()):
        with database.owner(user_id) as conn:
            tables[table] = _rows(conn, table, omit, user_id)
        progress((index + 1) * 100 // len(USER_TABLES))
    return {"format": 1, "tables": tables}
