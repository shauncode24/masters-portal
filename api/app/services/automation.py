"""Keeps an application in step with the profile and with itself, without being asked.

Rules, in short:
- A file uploaded for a checklist item moves it to "drafted". Removing that file moves it back, but
  only if the app set it. "Final" and "submitted" are only ever set by the owner (or by sending).
- A timeline task closes itself when the work behind it is done, and reopens if that changes. A task
  the owner reopens is left alone until the work changes again.
- What is set up once (checklist, fee expense, timeline) is not made again after being deleted.
Every automatic change is written to the activity log, so it can be seen and undone.
"""

from datetime import date
from uuid import UUID

from psycopg.types.json import Jsonb

from .. import clock
from ..db import Conn
from . import eligibility, fees, tasks
from .activity import log
from .eligibility import Facts
from .profile import insert_row, update_row


PER_APPLICATION = ("sop", "lor")


def sync_all(conn: Conn, user_id: UUID, facts: Facts, fx, today: date | None = None) -> None:
    today = today or clock.today()
    for row in conn.execute(
        "select a.id from app.application a join app.programme p on p.id = a.programme_id "
        "join app.university u on u.id = p.university_id where a.user_id = %s and u.country = %s",
        [user_id, facts.country],
    ).fetchall():
        sync_application(conn, user_id, row["id"], facts, fx, today)
    from . import visa

    visa.sync(conn, user_id, facts, today)


def _remember(conn: Conn, user_id: UUID, application_id: UUID, changes: dict) -> None:
    if changes:
        conn.execute(
            "update app.application set automations = automations || %s where id = %s and user_id = %s",
            [Jsonb(changes), application_id, user_id],
        )


def sync_application(
    conn: Conn, user_id: UUID, application_id: UUID, facts: Facts, fx, today: date | None = None
) -> None:
    from . import universities

    today = today or clock.today()
    a = conn.execute(
        "select a.*, p.deadline, p.accepted, p.aps_required, p.id as programme_id, p.name as programme, "
        "u.name as university, u.country from app.application a join app.programme p on p.id = a.programme_id "
        "join app.university u on u.id = p.university_id where a.id = %s and a.user_id = %s",
        [application_id, user_id],
    ).fetchone()
    if not a or not a["accepted"] or a["status"] == "archived":
        return
    done = dict(a["automations"] or {})
    new: dict = {}
    where = f"{a['university']} · {a['programme']}"
    detail = {"programme_id": str(a["programme_id"])}

    # 1. The usual documents, once.
    if not done.get("checklist"):
        if not conn.execute(
            "select 1 from app.application_document where application_id = %s", [application_id]
        ).fetchone():
            universities.add_standard_documents(conn, user_id, application_id)
            log(conn, user_id, "auto.checklist", {**detail, "message": f"Made the document checklist for {where}."})
        new["checklist"] = True
    if a["aps_required"] and a["country"] == "de" and not done.get("aps_item"):
        if not conn.execute(
            "select 1 from app.application_document where application_id = %s and kind = 'aps'", [application_id]
        ).fetchone():
            position = conn.execute(
                "select coalesce(max(position) + 1, 0) as n from app.application_document where application_id = %s",
                [application_id],
            ).fetchone()["n"]
            insert_row(conn, "application_document", {
                "user_id": user_id, "application_id": application_id, "kind": "aps",
                "label": "APS certificate", "position": position, "profile_slot": "aps",
            })
            log(conn, user_id, "auto.checklist", {**detail, "message": f"Added the APS certificate to the checklist for {where}."})
        new["aps_item"] = True

    # 2. Checklist items follow the profile's files.
    items = conn.execute(
        "select * from app.application_document where application_id = %s and user_id = %s",
        [application_id, user_id],
    ).fetchall()
    for item in items:
        slot = item["profile_slot"]
        if not slot:
            continue
        # A statement or letter is written for one application: only a file the owner attached counts.
        have = item["document_id"] is not None if slot in PER_APPLICATION else eligibility.has_slot(slot, facts)
        # An item that already has its file attached and sits at "not started" by the owner's hand
        # was undone on purpose; it is not ticked again.
        undone = (
            slot not in PER_APPLICATION and item["document_id"] is not None and item["status_source"] == "manual"
        )
        if have and item["status"] == "not_started" and not undone:
            update_row(conn, "application_document", item["id"], user_id, {"status": "drafted", "status_source": "auto"})
            log(conn, user_id, "auto.document_drafted", {
                **detail, "message": f"Marked “{item['label']}” as drafted for {where}: the file is in your profile.",
            })
        elif not have and item["status"] == "drafted" and item["status_source"] == "auto":
            update_row(conn, "application_document", item["id"], user_id, {"status": "not_started", "status_source": "manual"})
            log(conn, user_id, "auto.document_reset", {
                **detail, "message": f"“{item['label']}” for {where} is back to not started: the file is no longer in your profile.",
            })
        if slot in ("passport", "aps", "school10", "school12", "syllabus") and not item["document_id"]:
            files = conn.execute(
                "select id from app.document where user_id = %s and slot = %s and superseded_by is null",
                [user_id, slot],
            ).fetchall()
            if len(files) == 1:
                update_row(conn, "application_document", item["id"], user_id, {"document_id": files[0]["id"]})

    # 3. The application fee as an expense, once.
    if a["fee_amount"] is not None and not done.get("fee") and fx is not None:
        fees.push(conn, user_id, application_id, fx)

    # 4. The timeline, once, when there is a deadline.
    if a["deadline"] and not done.get("timeline"):
        created, _ = tasks.make_timeline(conn, user_id, application_id, a["deadline"], today, True)
        new["timeline"] = True
        if created:
            log(conn, user_id, "auto.timeline", {
                **detail, "message": f"Added {created} task{'s' if created != 1 else ''} counted back from the deadline for {where}.",
            })

    _remember(conn, user_id, application_id, new)
    _sync_tasks(conn, user_id, application_id, where, detail)


def _sync_tasks(conn: Conn, user_id: UUID, application_id: UUID, where: str, detail: dict) -> None:
    rows = {
        r["template_key"]: r for r in conn.execute(
            "select * from app.task where application_id = %s and user_id = %s and template_key = any(%s)",
            [application_id, user_id, list(tasks.AUTO_KEYS)],
        ).fetchall()
    }
    for key in tasks.AUTO_KEYS:
        row = rows.get(key)
        if not row:
            continue
        missing = tasks.evidence(conn, user_id, application_id, key)
        if missing is None:
            if not row["done"] and not row["auto_hold"]:
                # "and not done": two requests can get here at once, and only one may log it.
                if conn.execute(
                    "update app.task set done = true, done_at = now(), auto_done = true "
                    "where id = %s and user_id = %s and not done",
                    [row["id"], user_id],
                ).rowcount:
                    log(conn, user_id, "auto.task_done", {**detail, "message": f"Ticked “{row['title']}” for {where}: it is done."})
        else:
            if row["auto_hold"]:
                conn.execute("update app.task set auto_hold = false where id = %s and user_id = %s", [row["id"], user_id])
            if row["done"] and row["auto_done"]:
                if conn.execute(
                    "update app.task set done = false, done_at = null, auto_done = false "
                    "where id = %s and user_id = %s and done",
                    [row["id"], user_id],
                ).rowcount:
                    log(conn, user_id, "auto.task_reopened", {**detail, "message": f"Reopened “{row['title']}” for {where}: {missing}"})
