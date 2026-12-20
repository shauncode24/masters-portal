"""Syllabus sections, their links to subjects, and prerequisite suggestions."""

import logging
from uuid import UUID

from typing import Annotated

from fastapi import APIRouter, File, Request, UploadFile

from ..deps import User, UserDb
from ..errors import api_error
from ..pipeline import layout, tidy, typed
from ..pipeline.files import PDF, BadFile, page_count, sniff
from ..pipeline.read import lines, read_pages
from ..schemas import Job
from ..pipeline.areas import AREAS
from ..schemas_syllabus import (
    AreaChoice, Block, EditIn, LinkIn, ReadText, SyllabusSectionDetail, SyllabusOverview, TypedIn,
)
from ..services import documents, jobs, syllabus
from ..services.activity import log

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/syllabus", tags=["syllabus"])

# A syllabus for one subject, given as a picture or a short PDF.
_MAX_BYTES, _MAX_PAGES = 10 * 1024 * 1024, 6


@router.get("")
def read_syllabus(user: User, db: UserDb) -> SyllabusOverview:
    return syllabus.overview(db, user.id)


@router.get("/areas")
def list_areas(user: User) -> list[AreaChoice]:
    """The subject areas a programme requirement can name."""
    return [AreaChoice(key=key, label=label) for key, label, _ in AREAS]


@router.get("/sections/{section_id}")
def read_section(
    section_id: UUID, request: Request, user: User, db: UserDb
) -> SyllabusSectionDetail:
    return _detail(request, user, db, section_id)


def _detail(request: Request, user: User, db: UserDb, section_id: UUID) -> SyllabusSectionDetail:
    detail = syllabus.section_detail(db, user.id, section_id)
    if detail.edited:
        return detail
    detail.body = tidy.clean(detail.body)
    if detail.document_id is None:
        detail.blocks = [Block.model_validate(b) for b in typed.blocks(detail.body)]
        return detail
    document = documents.get_row(db, user.id, detail.document_id)
    path, mime = documents.viewable(document)
    if mime == PDF and detail.code:
        try:
            data = request.app.state.storage.download(path)
            found = layout.blocks(data, detail.page_start, detail.page_end, detail.code)
            detail.blocks = [Block.model_validate(b) for b in found]
        except Exception:
            # The stored text is still worth showing.
            logger.exception("Could not lay out section %s", section_id)
    return detail


@router.put("/sections/{section_id}/text")
def edit_section(
    section_id: UUID, data: EditIn, request: Request, user: User, db: UserDb
) -> SyllabusSectionDetail:
    syllabus.edit(db, user.id, section_id, [block.model_dump() for block in data.blocks])
    log(db, user.id, "syllabus.edited", {"section": str(section_id)})
    return _detail(request, user, db, section_id)


@router.delete("/sections/{section_id}/text")
def restore_section(
    section_id: UUID, request: Request, user: User, db: UserDb
) -> SyllabusSectionDetail:
    """Drop the corrections and show what was read."""
    syllabus.edit(db, user.id, section_id, None)
    return _detail(request, user, db, section_id)


@router.post("/typed/preview")
def preview_typed(data: TypedIn, user: User) -> list[Block]:
    """How pasted text would be shown, before it is saved."""
    return typed.blocks(data.text)


@router.post("/typed/read")
def read_typed(file: Annotated[UploadFile, File()], request: Request, user: User) -> ReadText:
    """The text of a picture or short PDF, for the user to check. The file is not kept."""
    data = file.file.read(_MAX_BYTES + 1)
    if len(data) > _MAX_BYTES:
        raise api_error(413, "file_too_large", "Use a file under 10 MB.")
    try:
        mime = sniff(data)
        pages = page_count(data, mime)
    except BadFile as error:
        raise api_error(415, "bad_file", str(error)) from error
    if pages > _MAX_PAGES:
        raise api_error(
            422, "too_many_pages",
            "Upload a whole syllabus under Syllabus files; here, only one subject's pages.",
        )
    found = read_pages(
        data, mime, pages, request.app.state.settings.tesseract_cmd, pictures=False
    )
    return ReadText(text="\n".join(line.text for line in lines(found))[:60_000])


@router.post("/courses/{course_id}/typed")
def add_typed(course_id: UUID, data: TypedIn, user: User, db: UserDb) -> SyllabusOverview:
    syllabus.add_typed(db, user.id, course_id, data.text)
    log(db, user.id, "syllabus.typed", {"course": str(course_id)})
    return syllabus.overview(db, user.id)


@router.put("/sections/{section_id}/link")
def link_section(section_id: UUID, data: LinkIn, user: User, db: UserDb) -> SyllabusOverview:
    syllabus.link(db, user.id, section_id, data.course_id)
    log(db, user.id, "syllabus.linked", {"section": str(section_id), "course": str(data.course_id)})
    return syllabus.overview(db, user.id)


@router.post("/sections/{section_id}/confirm")
def confirm_section(section_id: UUID, user: User, db: UserDb) -> SyllabusOverview:
    syllabus.confirm(db, user.id, section_id)
    log(db, user.id, "syllabus.confirmed", {"section": str(section_id)})
    return syllabus.overview(db, user.id)


@router.delete("/sections/{section_id}")
def delete_section(section_id: UUID, user: User, db: UserDb) -> SyllabusOverview:
    syllabus.remove(db, user.id, section_id)
    log(db, user.id, "syllabus.removed", {"section": str(section_id)})
    return syllabus.overview(db, user.id)


@router.post("/documents/{document_id}/split", status_code=202)
def split_again(document_id: UUID, user: User, db: UserDb) -> Job:
    """Run the split again. Sections the user decided on are kept."""
    row = documents.get_row(db, user.id, document_id)
    if row["slot"] != "syllabus" or row["superseded_by"]:
        raise api_error(409, "not_a_syllabus", "Only the current syllabus file can be split.")
    waiting = jobs.latest_job(db, user.id, "syllabus")
    if row["extraction"] == "queued" and waiting and waiting.status in ("queued", "running"):
        return waiting
    db.execute(
        "update app.document set extraction = 'queued', extraction_note = null "
        "where id = %s and user_id = %s",
        [document_id, user.id],
    )
    return jobs.enqueue(db, user.id, "syllabus", {"document_id": str(document_id)})
