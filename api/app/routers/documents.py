import subprocess
from io import BytesIO
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, File, Form, Path, Request, Response, UploadFile

from ..deps import User, UserDb
from ..errors import api_error
from ..pipeline import files
from ..pipeline.read import read_region
from ..pipeline.templates import kind_of
from ..schemas_profile import (
    DocumentIn,
    ExtractedField,
    Link,
    Profile,
    RegionIn,
    RegionText,
)
from ..services import documents, jobs
from .sections import current_profile

router = APIRouter(prefix="/documents", tags=["documents"])

# Large enough to read small print on a phone, small enough to load quickly.
_PAGE_SIDE = 1600
_KEPT_PAGES = 24
_pages: dict[tuple[str, int], bytes] = {}


@router.post("", status_code=201)
def upload_document(
    request: Request,
    user: User,
    db: UserDb,
    file: Annotated[UploadFile, File()],
    slot: Annotated[str, Form(max_length=60)],
    replaces: Annotated[UUID | None, Form()] = None,
) -> Profile:
    settings = request.app.state.settings
    data = file.file.read(settings.upload_limit_mb * 1024 * 1024 + 1)
    storage = request.app.state.storage
    document_id = documents.upload(
        db,
        request.app.state.storage,
        settings,
        request.app.state.templates,
        user.id,
        slot,
        file.filename or "file",
        data,
        replaces,
    )
    row = documents.get_row(db, user.id, document_id)
    paths = [p for p in (row["storage_path"], row["view_path"]) if p]
    request.state.on_failure.append(lambda: storage.remove(paths))
    return current_profile(request, db, user)


@router.patch("/{document_id}")
def rename_document(
    document_id: UUID, data: DocumentIn, request: Request, user: User, db: UserDb
) -> Profile:
    documents.get_row(db, user.id, document_id)
    db.execute(
        "update app.document set title = %s where id = %s and user_id = %s",
        [data.title, document_id, user.id],
    )
    return current_profile(request, db, user)


@router.delete("/{document_id}")
def delete_document(document_id: UUID, request: Request, user: User, db: UserDb) -> Profile:
    documents.delete(db, request.app.state.storage, user.id, document_id)
    return current_profile(request, db, user)


@router.get("/{document_id}/link")
def document_link(document_id: UUID, request: Request, user: User, db: UserDb) -> Link:
    """A short-lived address for the original file."""
    row = documents.get_row(db, user.id, document_id)
    return Link(url=request.app.state.storage.signed_link(row["storage_path"], row["filename"]))


@router.get(
    "/{document_id}/pages/{number}",
    response_class=Response,
    responses={200: {"content": {"image/jpeg": {}}}},
)
def document_page(
    document_id: UUID,
    number: Annotated[int, Path(ge=1, le=documents.MAX_PAGES)],
    request: Request,
    user: User,
    db: UserDb,
) -> Response:
    row = documents.get_row(db, user.id, document_id)
    if number > row["page_count"]:
        raise api_error(404, "page_not_found", "The document has no such page.")
    path, mime = documents.viewable(row)
    # Ownership was checked above; the key is the file's own path, which never changes.
    key = (path, number)
    image = _pages.get(key)
    if image is None:
        data = request.app.state.storage.download(path)
        output = BytesIO()
        files.render_page(data, mime, number, _PAGE_SIDE).save(output, "JPEG", quality=85)
        image = _pages[key] = output.getvalue()
        while len(_pages) > _KEPT_PAGES:
            _pages.pop(next(iter(_pages)), None)
    return Response(image, media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})


@router.post("/{document_id}/read-region")
def read_document_region(
    document_id: UUID, box: RegionIn, request: Request, user: User, db: UserDb
) -> RegionText:
    """OCR a box the user drew, for documents that were not read automatically."""
    row = documents.get_row(db, user.id, document_id)
    if box.page > row["page_count"]:
        raise api_error(404, "page_not_found", "The document has no such page.")
    path, mime = documents.viewable(row)
    data = request.app.state.storage.download(path)
    try:
        text = read_region(
            data,
            mime,
            box.page,
            (box.x, box.y, box.width, box.height),
            request.app.state.settings.tesseract_cmd,
        )
    except (OSError, subprocess.SubprocessError) as error:
        raise api_error(503, "ocr_unavailable", "That area could not be read.") from error
    return RegionText(text=text)


@router.post("/{document_id}/extract")
def read_again(document_id: UUID, request: Request, user: User, db: UserDb) -> Profile:
    row = documents.get_row(db, user.id, document_id)
    kind = kind_of(row["slot"])
    if not any(t.kind == kind for t in request.app.state.templates):
        raise api_error(409, "no_template", "There is no template for this kind of document yet.")
    if row["extraction"] != "queued":
        db.execute(
            "update app.document set extraction = 'queued', extraction_note = null "
            "where id = %s and user_id = %s",
            [document_id, user.id],
        )
        jobs.enqueue(db, user.id, "extract", {"document_id": str(document_id)})
    return current_profile(request, db, user)


@router.get("/{document_id}/extraction")
def extraction_report(document_id: UUID, user: User, db: UserDb) -> list[ExtractedField]:
    documents.get_row(db, user.id, document_id)
    rows = db.execute(
        "select label, value, page, status, message from app.extracted_field "
        "where document_id = %s and user_id = %s order by created_at, label",
        [document_id, user.id],
    ).fetchall()
    return [ExtractedField(**row) for row in rows]
