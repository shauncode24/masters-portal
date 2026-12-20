"""Deleted programmes, files and expenses are kept for 30 days so they can be put back."""

from datetime import timedelta
from uuid import UUID

from psycopg import sql
from psycopg.types.json import Jsonb

from ..db import Conn
from ..errors import api_error
from . import fees

KEEP = timedelta(days=30)


def _missing():
    return api_error(404, "bin_item_not_found", "That item is no longer in the bin.")


def _rows(conn: Conn, table: str, where: str, params: list) -> list[dict]:
    query = sql.SQL("select to_jsonb(t) as row from app.{} t where " + where).format(sql.Identifier(table))
    return [r["row"] for r in conn.execute(query, params).fetchall()]


def _put(conn: Conn, user_id: UUID, kind: str, label: str, data: dict) -> None:
    conn.execute(
        "insert into app.bin (user_id, kind, label, data) values (%s, %s, %s, %s)",
        [user_id, kind, label[:200], Jsonb(data)],
    )


def insert_row(conn: Conn, table: str, row: dict) -> None:
    """Put a kept row back exactly as it was."""
    query = sql.SQL("insert into app.{t} select * from jsonb_populate_record(null::app.{t}, %s)")
    conn.execute(query.format(t=sql.Identifier(table)), [Jsonb(row)])


def _exists(conn: Conn, table: str, row_id, user_id: UUID) -> bool:
    if not row_id:
        return False
    query = sql.SQL("select 1 from app.{} where id = %s and user_id = %s").format(sql.Identifier(table))
    return bool(conn.execute(query, [row_id, user_id]).fetchone())


# Keeping ------------------------------------------------------------------------------------


def keep_programme(conn: Conn, user_id: UUID, programme_id: UUID) -> None:
    found = conn.execute(
        "select p.university_id, a.id as application_id, p.name, u.name as university from app.programme p "
        "join app.university u on u.id = p.university_id join app.application a on a.programme_id = p.id "
        "where p.id = %s and p.user_id = %s",
        [programme_id, user_id],
    ).fetchone()
    if not found:
        return
    app_id = found["application_id"]
    data = {
        "university": _rows(conn, "university", "id = %s", [found["university_id"]]),
        "programme": _rows(conn, "programme", "id = %s", [programme_id]),
        "programme_requirement": _rows(conn, "programme_requirement", "programme_id = %s", [programme_id]),
        "application": _rows(conn, "application", "id = %s", [app_id]),
    }
    for table in ("status_history", "offer", "application_document", "recommender", "task"):
        data[table] = _rows(conn, table, "application_id = %s", [app_id])
    for table in ("funding", "fit_item"):
        data[table] = _rows(conn, table, "programme_id = %s", [programme_id])
    ids = [t["id"] for t in data["task"]]
    data["task_dependency"] = _rows(
        conn,
        "task_dependency",
        "user_id = %s and (task_id = any(%s::uuid[]) or depends_on_id = any(%s::uuid[]))",
        [user_id, ids, ids],
    )
    data["expense"] = _rows(conn, "expense", "user_id = %s and application_id = %s", [user_id, app_id])
    _put(conn, user_id, "programme", f"{found['university']} · {found['name']}", data)


def keep_document(conn: Conn, user_id: UUID, document_id: UUID, entered: dict | None = None) -> None:
    row = _rows(conn, "document", "id = %s and user_id = %s", [document_id, user_id])[0]
    _put(conn, user_id, "document", row["filename"], {"document": [row], "entered": entered})


def keep_expense(conn: Conn, user_id: UUID, expense_id: UUID) -> None:
    rows = _rows(conn, "expense", "id = %s and user_id = %s", [expense_id, user_id])
    if rows:
        receipts = [str(r["id"]) for r in conn.execute(
            "select id from app.document where user_id = %s and slot = %s", [user_id, f"receipt:{expense_id}"]
        ).fetchall()]
        _put(conn, user_id, "expense", rows[0]["title"], {"expense": rows, "receipts": receipts})


# Listing, restoring and emptying ------------------------------------------------------------


def _files(kind: str, data: dict) -> list[str]:
    if kind != "document":
        return []
    row = data["document"][0]
    return [p for p in (row.get("storage_path"), row.get("view_path")) if p]


def purge_expired(conn: Conn, storage, user_id: UUID) -> None:
    old = conn.execute(
        "delete from app.bin where user_id = %s and created_at < now() - %s returning kind, data",
        [user_id, KEEP],
    ).fetchall()
    paths = [p for entry in old for p in _files(entry["kind"], entry["data"])]
    if paths:
        storage.remove(paths)


def purge_all_expired(database, storage) -> None:
    """The worker's daily sweep, so the 30 days hold for people who never open the bin."""
    with database.worker() as conn:
        rows = conn.execute("select * from app.claim_expired_bin()").fetchall()
        # Inside the transaction: if the files cannot be removed, the entries stay for next time.
        paths = [p for entry in rows for p in _files(entry["kind"], entry["data"])]
        if paths:
            storage.remove(paths)


def list_items(conn: Conn, user_id: UUID) -> list[dict]:
    rows = conn.execute(
        "select id, kind, label, created_at from app.bin where user_id = %s order by created_at desc",
        [user_id],
    ).fetchall()
    return [{**r, "expires_at": r["created_at"] + KEEP} for r in rows]


def _get(conn: Conn, user_id: UUID, item_id: UUID) -> dict:
    row = conn.execute(
        "select * from app.bin where id = %s and user_id = %s for update", [item_id, user_id]
    ).fetchone()
    if not row:
        raise _missing()
    return row


def purge(conn: Conn, storage, user_id: UUID, item_id: UUID) -> None:
    entry = _get(conn, user_id, item_id)
    conn.execute("delete from app.bin where id = %s and user_id = %s", [item_id, user_id])
    # Last, so a failure here rolls the record back and the user can retry.
    if paths := _files(entry["kind"], entry["data"]):
        storage.remove(paths)


def restore(conn: Conn, user_id: UUID, item_id: UUID) -> None:
    entry = _get(conn, user_id, item_id)
    data = entry["data"]
    if entry["kind"] == "programme":
        _restore_programme(conn, user_id, data)
    elif entry["kind"] == "document":
        from . import documents

        row = dict(data["document"][0], superseded_by=None)
        insert_row(conn, "document", row)
        documents.restore_values(conn, user_id, row, data.get("entered"))
    else:
        row = dict(data["expense"][0])
        for column, table in (("application_id", "application"), ("university_id", "university")):
            if not _exists(conn, table, row.get(column), user_id):
                row[column] = None
        insert_row(conn, "expense", row)
        conn.execute(
            "update app.document set slot = %s where user_id = %s and slot = 'other' and id = any(%s::uuid[])",
            [f"receipt:{row['id']}", user_id, data.get("receipts", [])])
        fee = conn.execute("select * from app.expense where id = %s and user_id = %s", [row["id"], user_id]).fetchone()
        if fee["status"] == "paid":
            fees.pull(conn, user_id, fee)
    conn.execute("delete from app.bin where id = %s and user_id = %s", [item_id, user_id])


def _restore_programme(conn: Conn, user_id: UUID, data: dict) -> None:
    university = data["university"][0]
    university_id = university["id"]
    if not _exists(conn, "university", university_id, user_id):
        same = conn.execute(
            "select id from app.university where user_id = %s and country = %s and lower(name) = lower(%s)",
            [user_id, university["country"], university["name"]],
        ).fetchone()
        if same:
            university_id = str(same["id"])
        else:
            insert_row(conn, "university", university)
    insert_row(conn, "programme", dict(data["programme"][0], university_id=university_id))
    for table in ("programme_requirement", "application", "status_history", "offer", "funding"):
        for row in data[table]:
            insert_row(conn, table, row)
    # Links to things deleted since are dropped, not restored.
    for row in data["application_document"]:
        if not _exists(conn, "document", row.get("document_id"), user_id):
            row = dict(row, document_id=None)
        # Kept before submission had its own column.
        if not row.get("submission"):
            sent = row["status"] == "submitted"
            row = dict(row, status="final" if sent else row["status"], submission="submitted" if sent else "not_submitted")
        insert_row(conn, "application_document", row)
    for row in data["recommender"]:
        if not _exists(conn, "referee", row["referee_id"], user_id):
            continue
        if not _exists(conn, "document", row.get("document_id"), user_id):
            row = dict(row, document_id=None)
        insert_row(conn, "recommender", row)
    for row in data["fit_item"]:
        for column, table in (("course_id", "academic_course"), ("section_id", "syllabus_section")):
            if row.get(column) and not _exists(conn, table, row[column], user_id):
                row = dict(row, **{column: None})
        insert_row(conn, "fit_item", row)
    for row in data["task"]:
        insert_row(conn, "task", row)
    for row in data["task_dependency"]:
        if _exists(conn, "task", row["task_id"], user_id) and _exists(conn, "task", row["depends_on_id"], user_id):
            insert_row(conn, "task_dependency", row)
    for row in data["expense"]:
        if _exists(conn, "expense", row["id"], user_id):
            conn.execute(
                "update app.expense set application_id = %s, university_id = %s where id = %s and user_id = %s",
                [row["application_id"], university_id, row["id"], user_id],
            )
        else:
            insert_row(conn, "expense", dict(row, university_id=university_id))
