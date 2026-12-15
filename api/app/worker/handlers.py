"""One function per job kind. Each runs under the identity of the job's owner."""

from collections.abc import Callable
from dataclasses import dataclass
from uuid import UUID

from ..config import Settings
from ..db import Database
from ..pipeline.apply import apply
from ..pipeline.read import lines, read_pages
from ..pipeline.templates import Template, classify, extract, kind_of
from ..services.documents import MAX_READ_PAGES, viewable
from ..services.export import build_export
from ..services.storage import Storage


@dataclass(frozen=True)
class Services:
    settings: Settings
    storage: Storage
    templates: list[Template]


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
        _finish(context, document_id, "done", note)
    except Exception:
        _finish(
            context,
            document_id,
            "failed",
            "The document could not be read. Try again, or type the values.",
        )
        raise
    return None


HANDLERS: dict[str, Handler] = {"export": export, "extract": read_document}

# Kinds whose new result replaces the stored result of earlier jobs.
SINGLE_RESULT = {"export"}
