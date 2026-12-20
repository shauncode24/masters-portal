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
from . import jobs, provenance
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
        if old:
            _discard(conn, user_id, old, document_id, reading=extraction == "queued")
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


def _is_marksheet(slot: str) -> bool:
    return slot in ("school10", "school12") or slot.startswith("semester:")


def _discard(conn: Conn, user_id: UUID, row: dict, replacement: UUID | None = None, reading: bool = False) -> None:
    """Bin a file and its older versions; for a marksheet, what was entered from it goes too.

    While another file for the same place remains, only the values read from the binned ones are
    cleared. `reading` says the replacement is about to be read.
    """
    slot = row["slot"]
    ids = [r["id"] for r in conn.execute(
        "with recursive chain as (select %(id)s::uuid as id union "
        "select d.id from app.document d join chain c on d.superseded_by = c.id where d.user_id = %(user)s) "
        "select id from chain",
        {"id": row["id"], "user": user_id},
    ).fetchall()]
    kept = [*ids, replacement] if replacement else ids
    entered = None
    if not _is_marksheet(slot):
        pass
    elif conn.execute(
        "select 1 from app.document where user_id = %s and slot = %s and superseded_by is null "
        "and not (id = any(%s))", [user_id, slot, kept],
    ).fetchone():
        entered = _snapshot(conn, user_id, slot)
        _retract(conn, user_id, slot, ids)
    elif slot.startswith("semester:") and replacement and reading:
        _await_semester(conn, user_id, slot, replacement)
    else:
        entered = _snapshot(conn, user_id, slot)
        _clear(conn, user_id, slot)
    for document_id in ids:
        if replacement:
            # Checklist and letter links move to the new file.
            for table in ("application_document", "recommender"):
                conn.execute(
                    f"update app.{table} set document_id = %s where document_id = %s and user_id = %s",
                    [replacement, document_id, user_id],
                )
        bin_.keep_document(conn, user_id, document_id, entered if document_id == row["id"] else None)
        conn.execute("delete from app.document where id = %s and user_id = %s", [document_id, user_id])
        log(conn, user_id, "document.deleted", {"document_id": str(document_id), "slot": slot, "name": row["filename"]})


# What a marksheet fills: the record, its provenance name, its rows, theirs, and the column linking them.
_SCHOOL = ("education_record", "education", "subject_row", "subject", "education_id")
_SEMESTER = ("semester", "semester", "academic_course", "course", "semester_id")


def _filled_by(conn: Conn, user_id: UUID, slot: str):
    """The record a marksheet slot fills, with the ids of its rows; None when nothing is entered."""
    kind, _, part = slot.partition(":")
    names, column, value = (_SEMESTER, "number", int(part)) if kind == "semester" else (_SCHOOL, "level", slot)
    table, _, child, _, link = names
    record = conn.execute(
        f"select id from app.{table} where user_id = %s and {column} = %s for update", [user_id, value]
    ).fetchone()
    if not record:
        return None
    rows = [r["id"] for r in conn.execute(
        f"select id from app.{child} where user_id = %s and {link} = %s", [user_id, record["id"]]
    ).fetchall()]
    return names, record["id"], rows


def _forget(conn: Conn, user_id: UUID, ids: list[UUID]) -> None:
    conn.execute("delete from app.field_provenance where user_id = %s and record_id = any(%s)", [user_id, ids])


def _clear(conn: Conn, user_id: UUID, slot: str) -> None:
    """Everything entered for one school standard or semester, typed values included."""
    found = _filled_by(conn, user_id, slot)
    if not found:
        return
    (table, *_), record_id, rows = found
    _forget(conn, user_id, [record_id, *rows])
    # The rows go with it.
    conn.execute(f"delete from app.{table} where id = %s and user_id = %s", [record_id, user_id])


def _snapshot(conn: Conn, user_id: UUID, slot: str) -> dict | None:
    """The record a marksheet filled, with everything hanging off it, as it is now."""
    found = _filled_by(conn, user_id, slot)
    if not found:
        return None
    (table, _, child, _, _), record_id, rows = found

    def take(name: str, column: str, ids: list) -> list[dict]:
        return [r["row"] for r in conn.execute(
            sql.SQL("select to_jsonb(t) as row from app.{} t where user_id = %s and {} = any(%s)").format(
                sql.Identifier(name), sql.Identifier(column)), [user_id, ids]).fetchall()]

    data = {
        "record": take(table, "id", [record_id])[0], "rows": take(child, "id", rows),
        "provenance": take("field_provenance", "record_id", [record_id, *rows]),
    }
    if child == "academic_course":
        data["course_fact"] = take("course_fact", "course_id", rows)
        links = (("fit_item", "course_id"), ("syllabus_section", "course_id"),
                 ("syllabus_section", "suggested_course_id"))
        data["links"] = [
            [name, column, row["id"], row[column]]
            for name, column in links for row in take(name, column, rows)
        ]
    return data


def restore_values(conn: Conn, user_id: UUID, document: dict, data: dict | None) -> None:
    """After a marksheet comes back from the bin, put back what was entered from it.

    Values entered since are never overwritten; the file is read again instead.
    """
    slot = document["slot"]
    if not _is_marksheet(slot):
        return
    if not data or _filled_by(conn, user_id, slot):
        if document["extraction"] == "done":
            conn.execute("update app.document set extraction = 'queued' where id = %s and user_id = %s",
                         [document["id"], user_id])
            jobs.enqueue(conn, user_id, "extract", {"document_id": str(document["id"])})
        return
    semester = slot.startswith("semester:")
    table, _, child, _, _ = _SEMESTER if semester else _SCHOOL
    bin_.insert_row(conn, table, data["record"])
    for row in data["rows"]:
        bin_.insert_row(conn, child, row)
    for row in data.get("course_fact", []):
        bin_.insert_row(conn, "course_fact", row)
    for row in data["provenance"]:
        if row["document_id"] and not conn.execute(
            "select 1 from app.document where id = %s and user_id = %s", [row["document_id"], user_id]
        ).fetchone():
            row = dict(row, document_id=None)
        bin_.insert_row(conn, "field_provenance", row)
    for name, column, row_id, course_id in data.get("links", []):
        conn.execute(
            sql.SQL("update app.{} set {} = %s where id = %s and user_id = %s and {} is null").format(
                sql.Identifier(name), sql.Identifier(column), sql.Identifier(column)),
            [course_id, row_id, user_id])


def _await_semester(conn: Conn, user_id: UUID, slot: str, document_id: UUID) -> None:
    """Empty a semester for the file replacing its marksheet.

    Course names stay until that file is read, so a course in both keeps its syllabus and ECTS
    details. Each is marked as the new file's with no page; `drop_unread` removes those still so.
    """
    found = _filled_by(conn, user_id, slot)
    if not found:
        return
    _, record_id, courses = found
    _forget(conn, user_id, [record_id, *courses])
    conn.execute("update app.semester set printed_gpa = null where id = %s and user_id = %s", [record_id, user_id])
    conn.execute(
        "update app.academic_course set grade = null, marks = null, maximum = null, credits = null, "
        "grade_points = null where semester_id = %s and user_id = %s", [record_id, user_id],
    )
    for course_id in courses:
        for field in ("name", "code"):
            provenance.mark_extracted(conn, user_id, "course", course_id, field, document_id, None, None, True)


def drop_unread(conn: Conn, user_id: UUID, document_id: UUID) -> None:
    """Courses of a replaced marksheet that the new file did not list."""
    ids = [r["record_id"] for r in conn.execute(
        "select record_id from app.field_provenance where user_id = %s and document_id = %s "
        "and record_type = 'course' and field = 'name' and page is null", [user_id, document_id],
    ).fetchall()]
    if ids:
        conn.execute("delete from app.academic_course where user_id = %s and id = any(%s)", [user_id, ids])
        _forget(conn, user_id, ids)


def _retract(conn: Conn, user_id: UUID, slot: str, ids: list[UUID]) -> None:
    """Clear the values read from these files, saved or not. What the user typed or edited stays."""
    found = _filled_by(conn, user_id, slot)
    if not found:
        return
    (table, parent, child, child_type, _), record_id, rows = found
    values = conn.execute(
        "select record_type, record_id, field, source, document_id from app.field_provenance "
        "where user_id = %s and record_type in (%s, %s) and record_id = any(%s)",
        [user_id, parent, child_type, [record_id, *rows]],
    ).fetchall()
    gone = [f for f in values if f["source"] == "extracted" and f["document_id"] in (*ids, None)]
    typed = {f["record_id"] for f in values if f["source"] != "extracted"}
    # A row the file added goes as a whole, unless the user has worked on it.
    whole = {f["record_id"] for f in gone if f["record_type"] == child_type and f["field"] == "name"} - typed
    for f in gone:
        if f["record_id"] not in whole:
            conn.execute(
                sql.SQL("update app.{} set {} = null where id = %s and user_id = %s").format(
                    sql.Identifier(table if f["record_type"] == parent else child), sql.Identifier(f["field"])),
                [f["record_id"], user_id],
            )
        conn.execute(
            "delete from app.field_provenance where user_id = %s and record_id = %s and field = %s",
            [user_id, f["record_id"], f["field"]],
        )
    if whole:
        conn.execute(f"delete from app.{child} where user_id = %s and id = any(%s)", [user_id, list(whole)])
        _forget(conn, user_id, list(whole))


def delete(conn: Conn, storage: Storage, user_id: UUID, document_id: UUID) -> None:
    """To the bin, with any older version: the file itself stays until the bin is emptied."""
    _discard(conn, user_id, get_row(conn, user_id, document_id))
    bin_.purge_expired(conn, storage, user_id)
