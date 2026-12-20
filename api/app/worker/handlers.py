"""One function per job kind. Each runs under the identity of the job's owner."""

from collections.abc import Callable
from dataclasses import dataclass
from uuid import UUID

from ..config import Settings
from ..db import Database
from ..pipeline.apply import apply
from ..pipeline import syllabus as syllabus_rules
from ..pipeline.read import Line, lines, read_pages
from ..pipeline.templates import Template, classify, extract, kind_of
from ..services.context import sync
from ..services.crypto import FieldCipher
from ..services.documents import MAX_READ_PAGES, drop_unread, viewable
from ..services.rates import Frankfurter
from ..services import syllabus as syllabus_service
from ..services.export import build_export
from ..services.storage import Storage


@dataclass(frozen=True)
class Services:
    settings: Settings
    storage: Storage
    templates: list[Template]
    cipher: FieldCipher | None = None
    fx: Frankfurter | None = None


@dataclass(frozen=True)
class JobContext:
    services: Services
    database: Database
    job_id: UUID
    user_id: UUID
    payload: dict
    progress: Callable[[int], None]


Handler = Callable[[JobContext], dict | None]


def export(context: JobContext) -> dict:
    return build_export(context.database, context.user_id, context.progress)


def _finish(context: JobContext, document_id: str, state: str, note: str) -> None:
    with context.database.owner(context.user_id) as conn:
        conn.execute(
            "update app.document set extraction = %s, extraction_note = %s "
            "where id = %s and user_id = %s",
            [state, note, document_id, context.user_id],
        )


def read_document(context: JobContext) -> None:
    """Read one uploaded document and fill the profile from it."""
    document_id = context.payload["document_id"]
    with context.database.owner(context.user_id) as conn:
        document = conn.execute(
            "select * from app.document where id = %s and user_id = %s",
            [document_id, context.user_id],
        ).fetchone()
    # Deleted or replaced while it waited.
    if document is None or document["superseded_by"]:
        return None

    try:
        path, mime = viewable(document)
        data = context.services.storage.download(path)
        context.progress(10)
        total = min(document["page_count"], MAX_READ_PAGES)
        pages = read_pages(data, mime, total, context.services.settings.tesseract_cmd)
        context.progress(70)
        text = lines(pages)
        kind = kind_of(document["slot"])
        template = classify([t for t in context.services.templates if t.kind == kind], text)
        if template is None:
            other = classify(context.services.templates, text)
            note = "This document was not recognised. Type the values with it beside the form."
            if other:
                note = f"This looks like {other.name}, which belongs elsewhere. Nothing was filled."
            with context.database.owner(context.user_id) as conn:
                drop_unread(conn, context.user_id, document["id"])
            _finish(context, document_id, "no_template", note)
            return None

        found = extract(template, text, pages)
        with context.database.owner(context.user_id) as conn:
            conn.execute(
                "delete from app.extracted_field where document_id = %s and user_id = %s",
                [document_id, context.user_id],
            )
            note = apply(
                conn, context.user_id, document["id"], document["slot"], template, found
            )
            drop_unread(conn, context.user_id, document["id"])
            if kind == "semester":
                syllabus_service.rematch(conn, context.user_id)
        _finish(context, document_id, "done", note)
        # What was just read may settle a checklist item, a task or a visa step.
        if context.services.cipher:
            with context.database.owner(context.user_id) as conn:
                sync(context.services.cipher, context.services.fx, conn, context.user_id, "")
    except Exception:
        _finish(
            context,
            document_id,
            "failed",
            "The document could not be read. Try again, or type the values.",
        )
        raise
    return None


_CHUNK = 10


def split_syllabus(context: JobContext) -> None:
    """Cut a syllabus into course sections and match them to the marksheet subjects."""
    document_id = context.payload["document_id"]
    with context.database.owner(context.user_id) as conn:
        document = conn.execute(
            "select * from app.document where id = %s and user_id = %s",
            [document_id, context.user_id],
        ).fetchone()
    if document is None or document["superseded_by"] or document["slot"] != "syllabus":
        return None

    try:
        path, mime = viewable(document)
        data = context.services.storage.download(path)
        context.progress(5)
        text: list[Line] = []
        total = document["page_count"]
        for first in range(1, total + 1, _CHUNK):
            pages = read_pages(
                data, mime, min(_CHUNK, total - first + 1),
                context.services.settings.tesseract_cmd, first,
                pictures=False,
            )
            text.extend(lines(pages))
            context.progress(5 + 80 * min(first + _CHUNK - 1, total) // total)
        found = syllabus_rules.split(text)
        with context.database.owner(context.user_id) as conn:
            result = syllabus_service.store(conn, context.user_id, document["id"], found)
        if not found:
            note = (
                "No course-code headings were found, so nothing was split. "
                "Headings look like \"CS101 Data Structures\"."
            )
        else:
            note = (
                f"{result['sections']} sections found: {result['linked']} matched by code, "
                f"{result['to_confirm']} to confirm, {result['unmatched']} without a subject."
            )
        _finish(context, document_id, "done", note)
    except Exception:
        _finish(
            context, document_id, "failed",
            "The syllabus could not be read. Try again, or upload a clearer copy.",
        )
        raise
    return None


HANDLERS: dict[str, Handler] = {
    "export": export, "extract": read_document, "syllabus": split_syllabus,
}

# Kinds whose new result replaces the stored result of earlier jobs.
SINGLE_RESULT = {"export"}
