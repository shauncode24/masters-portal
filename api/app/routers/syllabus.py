"""Syllabus sections, their links to subjects, and prerequisite suggestions."""

import logging
from uuid import UUID

from fastapi import APIRouter, Request

from ..deps import User, UserDb
from ..errors import api_error
from ..pipeline import layout
from ..pipeline.files import PDF
from ..schemas import Job
from ..pipeline.areas import AREAS
from ..schemas_syllabus import AreaChoice, LinkIn, SyllabusSectionDetail, SyllabusOverview
from ..services import documents, jobs, syllabus
from ..services.activity import log

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/syllabus", tags=["syllabus"])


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
    detail = syllabus.section_detail(db, user.id, section_id)
    document = documents.get_row(db, user.id, detail.document_id)
    path, mime = documents.viewable(document)
    if mime == PDF and detail.code:
        try:
            data = request.app.state.storage.download(path)
            detail.blocks = layout.blocks(data, detail.page_start, detail.page_end, detail.code)
        except Exception:
            # The stored text is still worth showing.
            logger.exception("Could not lay out section %s", section_id)
    return detail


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
