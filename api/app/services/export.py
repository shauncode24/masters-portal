"""Self-service export of everything the app holds about one user."""

import base64
import json
import re
import zipfile
from collections.abc import Callable, Iterator
from datetime import date
from decimal import Decimal
from uuid import UUID

from psycopg import sql

from ..db import Conn, Database
from .crypto import FieldCipher
from .storage import Storage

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
    "personal_detail": set(),
    "education_record": set(),
    "subject_row": set(),
    "semester": set(),
    "academic_course": set(),
    "grading_scale": set(),
    "test_record": set(),
    "aps_record": set(),
    "experience_project": set(),
    # The files themselves go into the archive; where they are stored is internal.
    "document": {"storage_path", "view_path"},
    "extracted_field": set(),
    "field_provenance": set(),
    "university": set(),
    "programme": set(),
    "programme_requirement": set(),
    "application": set(),
    "status_history": set(),
    "offer": set(),
    "application_document": set(),
    "referee": set(),
    "recommender": set(),
    "funding": set(),
    "fit_item": set(),
    "visa_item": set(),
    "task": set(),
    "task_dependency": set(),
    "expense": set(),
    "budget": set(),
    "exchange_rate": set(),
    "syllabus_section": set(),
    "credit_setting": set(),
    "course_fact": set(),
    "credit_rule": set(),
    "bin": set(),
    "ai_conversation": set(),
    "ai_message": set(),
    "ai_proposal": set(),
}

# Stored encrypted. The job result keeps them that way; they are opened on download.
_ENCRYPTED = ("date_of_birth", "passport_number")


def _json_safe(value):
    # A datetime is a date too.
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, (bytes, memoryview)):
        return base64.b64encode(bytes(value)).decode()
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


def _open_secrets(tables: dict, user_id: UUID, cipher: FieldCipher) -> None:
    for row in tables.get("personal_detail", []):
        for field in _ENCRYPTED:
            stored = row.pop(f"{field}_enc", None)
            row[field] = (
                cipher.decrypt(base64.b64decode(stored), user_id, field) if stored else None
            )


def build_archive(
    conn: Conn,
    user_id: UUID,
    head: dict,
    exported: dict,
    cipher: FieldCipher,
    storage: Storage,
) -> Iterator[bytes]:
    """A zip with data.json and every file the user has uploaded."""
    _open_secrets(exported["tables"], user_id, cipher)
    documents = conn.execute(
        "select id, slot, filename, storage_path from app.document "
        "where user_id = %s order by slot, created_at",
        [user_id],
    ).fetchall()
    binned = conn.execute(
        "select data from app.bin where user_id = %s and kind = 'document'", [user_id]
    ).fetchall()
    files = []
    for document in documents:
        folder = re.sub(r"[^A-Za-z0-9-]+", "-", document["slot"].split(":")[0])
        files.append((f"files/{folder}/{str(document['id'])[:8]}-{document['filename']}", document["storage_path"]))
    for entry in binned:
        row = entry["data"]["document"][0]
        files.append((f"files/bin/{row['id'][:8]}-{row['filename']}", row["storage_path"]))
    data = json.dumps({**head, **exported}, indent=2, ensure_ascii=False)
    return _zip(data, files, storage)


class _Sink:
    """Collects what zipfile writes until it is sent. Not seekable, so the zip is written in one pass."""

    def __init__(self) -> None:
        self.parts: list[bytes] = []

    def write(self, data) -> int:
        self.parts.append(bytes(data))
        return len(data)

    def flush(self) -> None:
        pass

    def take(self) -> bytes:
        out, self.parts = b"".join(self.parts), []
        return out


def _zip(data: str, files: list[tuple[str, str]], storage: Storage) -> Iterator[bytes]:
    sink = _Sink()
    with zipfile.ZipFile(sink, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("data.json", data)
        yield sink.take()
        for name, path in files:
            archive.writestr(name, storage.download(path))
            yield sink.take()
    yield sink.take()
