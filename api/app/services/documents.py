"""Uploaded files: rules, storage and the records that point at them."""

import hashlib
import logging
import re
from uuid import UUID, uuid4

from psycopg import sql

from .. import countries
from ..config import Settings
from ..db import Conn
from ..errors import api_error
from ..pipeline import files
from ..pipeline.templates import Template, kind_of
from ..schemas_profile import Document
from . import bin as bin_
from . import jobs
from .activity import log
from .storage import Storage

_UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
_SLOT = re.compile(
    rf"^(school10|school12|semester:([1-9]|1[0-6])|test:{_UUID}|experience:{_UUID}"
    rf"|receipt:{_UUID}|visa:{_UUID}|syllabus|aps|sop|lor|passport|other)$"
)
# A whole-degree syllabus runs to a few hundred pages.
MAX_PAGES = 500
# Marksheets and score reports are short; reading more would only tie up the worker.
MAX_READ_PAGES = 10


def list_documents(conn: Conn, user_id: UUID) -> list[Document]:
    rows = conn.execute(
        "select *, superseded_by is not null as superseded from app.document "
        "where user_id = %s order by slot, created_at desc",
        [user_id],
    ).fetchall()
    return [Document(**row) for row in rows]


def get_row(conn: Conn, user_id: UUID, document_id: UUID) -> dict:
    row = conn.execute(
        "select * from app.document where id = %s and user_id = %s", [document_id, user_id]
    ).fetchone()
    if row is None:
        raise api_error(404, "document_not_found", "No such document.")
    return row


def viewable(row: dict) -> tuple[str, str]:
    """The path and type to show on screen."""
    if row["view_path"]:
        return row["view_path"], "image/jpeg"
    return row["storage_path"], row["mime_type"]


def _check_slot(conn: Conn, user_id: UUID, slot: str) -> None:
    if not _SLOT.match(slot):
        raise api_error(400, "bad_slot", "That is not something a file can be attached to.")
    kind, _, part = slot.partition(":")
    active = (conn.execute(
        "select preferences->>'country' as c from app.user_profile where user_id = %s", [user_id]
    ).fetchone() or {}).get("c") or "us"
    if not countries.slot_visible(slot, active):
        raise countries.wrong_country(countries.OTHER[active], "attach this file")
    table = {
        "test": "test_record", "experience": "experience_project", "receipt": "expense",
        "visa": "visa_item",
    }.get(kind)
    if table and not conn.execute(
        f"select 1 from app.{table} where id = %s and user_id = %s", [part, user_id]
    ).fetchone():
        raise api_error(404, "record_not_found", "Save the entry before attaching a file to it.")
    if kind == "test":
        name = conn.execute("select name from app.test_record where id = %s", [part]).fetchone()["name"]
        if not countries.test_visible(name, active):
            raise countries.wrong_country(countries.OTHER[active], "attach this file")


def _check_quota(conn: Conn, user_id: UUID, adding: int, settings: Settings) -> None:
    # Held until commit, so two uploads cannot both slip under the limit.
    conn.execute("select pg_advisory_xact_lock(hashtext(%s))", [f"upload:{user_id}"])
    # Files in the bin still take up space.
    used = conn.execute(
        "select (select coalesce(sum(size_bytes + view_size_bytes), 0) from app.document "
        "where user_id = %(user)s) "
        "+ (select coalesce(sum((b.data->'document'->0->>'size_bytes')::bigint "
        "+ (b.data->'document'->0->>'view_size_bytes')::bigint), 0) from app.bin b "
        "where b.user_id = %(user)s and b.kind = 'document') as used",
        {"user": user_id},
    ).fetchone()["used"]
    if used + adding > settings.storage_quota_mb * 1024 * 1024:
        raise api_error(
            413,
            "storage_full",
            f"You have used your {settings.storage_quota_mb} MB of storage. Delete old files.",
        )


def upload(
    conn: Conn,
    storage: Storage,
    settings: Settings,
    templates: list[Template],
    user_id: UUID,
    slot: str,
    filename: str,
    data: bytes,
    replaces: UUID | None,
) -> UUID:
    _check_slot(conn, user_id, slot)
    if len(data) > settings.upload_limit_mb * 1024 * 1024:
        raise api_error(413, "file_too_large", f"Files can be up to {settings.upload_limit_mb} MB.")
    try:
        mime = files.sniff(data)
        pages = files.page_count(data, mime)
        view = files.to_jpeg(data) if mime == files.HEIC else None
    except files.BadFile as error:
        raise api_error(415, "unsupported_file", str(error)) from None
    if pages > MAX_PAGES:
        raise api_error(413, "too_many_pages", f"Files can have up to {MAX_PAGES} pages.")
    old = get_row(conn, user_id, replaces) if replaces else None
    if old and old["slot"] != slot:
        raise api_error(400, "bad_slot", "A file can only replace one in the same place.")
    digest = hashlib.sha256(data).hexdigest()
    if not old and conn.execute(
        "select 1 from app.document where user_id = %s and slot = %s and sha256 = %s and superseded_by is null",
        [user_id, slot, digest],
    ).fetchone():
        raise api_error(409, "duplicate_file", "That exact file is already here.")
    _check_quota(conn, user_id, len(data) + len(view or b""), settings)

    document_id = uuid4()
    folder = f"{user_id}/{document_id}"
    path = f"{folder}/original.{files.EXTENSIONS[mime]}"
    view_path = f"{folder}/view.jpg" if view else None
    name = re.sub(r"[\x00-\x1f\\/]+", "_", filename).strip()[-120:] or "file"
    kind = kind_of(slot)
    readable = any(t.kind == kind for t in templates)
    extraction = "none" if kind is None else "queued" if readable else "no_template"
    # A syllabus is split into course sections instead of being read into fields.
    if slot == "syllabus":
        extraction = "queued"

    stored = []
    try:
        storage.upload(path, data, mime)
        stored.append(path)
        if view:
            storage.upload(view_path, view, "image/jpeg")
            stored.append(view_path)
        conn.execute(
            """
            insert into app.document (id, user_id, slot, title, filename, mime_type, size_bytes,
              sha256, storage_path, view_path, view_size_bytes, page_count, extraction)
            values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            [document_id, user_id, slot, name.rsplit(".", 1)[0], name, mime, len(data),
             digest, path, view_path, len(view or b""), pages,
             extraction],
        )
        if old and slot in _SINGLE_VERSION:
            _discard(conn, user_id, old, document_id)
        elif old:
            conn.execute(
                "update app.document set superseded_by = %s where id = %s and user_id = %s",
                [document_id, old["id"], user_id],
            )
        if slot == "syllabus":
            jobs.enqueue(conn, user_id, "syllabus", {"document_id": str(document_id)})
        elif extraction == "queued":
            jobs.enqueue(conn, user_id, "extract", {"document_id": str(document_id)})
        log(
            conn,
            user_id,
            "document.replaced" if old else "document.uploaded",
            {"document_id": str(document_id), "slot": slot, "name": name},
        )
    except Exception:
        if stored:
            try:
                storage.remove(stored)
            except Exception:
                logging.getLogger(__name__).exception("could not remove an abandoned upload")
        raise
    return document_id


# Slots that keep no older versions.
_SINGLE_VERSION = ("school10", "school12")


def _discard(conn: Conn, user_id: UUID, row: dict, replacement: UUID | None = None) -> None:
    """Bin a marksheet and its older versions, and what was entered for that standard with them.

    While another file for it remains, only the values read from the binned ones are cleared.
    """
    ids = [r["id"] for r in conn.execute(
        "with recursive chain as (select %(id)s::uuid as id union "
        "select d.id from app.document d join chain c on d.superseded_by = c.id where d.user_id = %(user)s) "
        "select id from chain",
        {"id": row["id"], "user": user_id},
    ).fetchall()]
    kept = [*ids, replacement] if replacement else ids
    if conn.execute(
        "select 1 from app.document where user_id = %s and slot = %s and superseded_by is null "
        "and not (id = any(%s))", [user_id, row["slot"], kept],
    ).fetchone():
        _retract(conn, user_id, row["slot"], ids)
    else:
        _clear(conn, user_id, row["slot"])
    for document_id in ids:
        if replacement:
            # Checklist and letter links move to the new file.
            for table in ("application_document", "recommender"):
                conn.execute(
                    f"update app.{table} set document_id = %s where document_id = %s and user_id = %s",
                    [replacement, document_id, user_id],
                )
        bin_.keep_document(conn, user_id, document_id)
        conn.execute("delete from app.document where id = %s and user_id = %s", [document_id, user_id])
        log(conn, user_id, "document.deleted", {"document_id": str(document_id), "slot": row["slot"], "name": row["filename"]})


def _clear(conn: Conn, user_id: UUID, level: str) -> None:
    """Everything entered for one school standard, typed values included."""
    record = conn.execute(
        "select id from app.education_record where user_id = %s and level = %s for update", [user_id, level]
    ).fetchone()
    if not record:
        return
    conn.execute(
        "delete from app.field_provenance where user_id = %(user)s and (record_id = %(id)s or record_id in "
        "(select id from app.subject_row where education_id = %(id)s and user_id = %(user)s))",
        {"user": user_id, "id": record["id"]},
    )
    # The subjects go with it.
    conn.execute("delete from app.education_record where id = %s and user_id = %s", [record["id"], user_id])


def _retract(conn: Conn, user_id: UUID, level: str, ids: list[UUID]) -> None:
    """Clear the values read from these files, saved or not. What the user typed or edited stays."""
    record = conn.execute(
        "select id from app.education_record where user_id = %s and level = %s for update", [user_id, level]
    ).fetchone()
    if not record:
        return
    subjects = [r["id"] for r in conn.execute(
        "select id from app.subject_row where user_id = %s and education_id = %s", [user_id, record["id"]]
    ).fetchall()]
    records = [record["id"], *subjects]
    found = conn.execute(
        "select record_type, record_id, field, source, document_id from app.field_provenance "
        "where user_id = %s and record_type in ('education', 'subject') and record_id = any(%s)",
        [user_id, records],
    ).fetchall()
    gone = [f for f in found if f["source"] == "extracted" and f["document_id"] in (*ids, None)]
    typed = {f["record_id"] for f in found if f["source"] != "extracted"}
    # A subject the file added goes as a whole, unless the user has worked on it.
    rows = {f["record_id"] for f in gone if f["record_type"] == "subject" and f["field"] == "name"} - typed
    for f in gone:
        if f["record_id"] not in rows:
            table = "education_record" if f["record_type"] == "education" else "subject_row"
            conn.execute(
                sql.SQL("update app.{} set {} = null where id = %s and user_id = %s").format(
                    sql.Identifier(table), sql.Identifier(f["field"])),
                [f["record_id"], user_id],
            )
        conn.execute(
            "delete from app.field_provenance where user_id = %s and record_id = %s and field = %s",
            [user_id, f["record_id"], f["field"]],
        )
    if rows:
        conn.execute("delete from app.subject_row where user_id = %s and id = any(%s)", [user_id, list(rows)])
        conn.execute("delete from app.field_provenance where user_id = %s and record_id = any(%s)", [user_id, list(rows)])


def delete(conn: Conn, storage: Storage, user_id: UUID, document_id: UUID) -> None:
    """To the bin: the file itself stays until the bin is emptied."""
    row = get_row(conn, user_id, document_id)
    if row["slot"] in _SINGLE_VERSION:
        _discard(conn, user_id, row)
        bin_.purge_expired(conn, storage, user_id)
        return
    bin_.keep_document(conn, user_id, document_id)
    # Older versions stay older. Only removing the newest brings the one before it back.
    conn.execute(
        "update app.document set superseded_by = %s where superseded_by = %s and user_id = %s",
        [row["superseded_by"], document_id, user_id],
    )
    conn.execute(
        "delete from app.document where id = %s and user_id = %s", [document_id, user_id]
    )
    log(conn, user_id, "document.deleted", {"document_id": str(document_id), "slot": row["slot"], "name": row["filename"]})
    bin_.purge_expired(conn, storage, user_id)
