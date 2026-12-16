"""Request and response models for the syllabus."""

from typing import Literal
from uuid import UUID

from pydantic import BaseModel

from .schemas_profile import Input, Num

# "auto" is an exact course-code match shown for review; "suggested" waits for the user.
LinkStatus = Literal["auto", "suggested", "confirmed", "unmatched"]
CourseStatus = Literal["covered", "to_confirm", "missing"]


class LinkIn(Input):
    """The course to link to, or none to say it belongs to no course."""

    course_id: UUID | None = None


class SyllabusSection(BaseModel):
    id: UUID
    document_id: UUID
    document_title: str
    code: str | None
    title: str
    page_start: int
    page_end: int
    status: LinkStatus
    method: Literal["code", "name"] | None
    score: Num | None
    course_id: UUID | None
    suggested_course_id: UUID | None
    decided: bool
    excerpt: str
    length: int


class BlockCell(BaseModel):
    text: str
    span: int


class Block(BaseModel):
    """A table or some paragraphs, as printed."""

    kind: Literal["table", "text"]
    heading: str = ""
    lines: list[str] = []
    rows: list[list[BlockCell]] = []


class SyllabusSectionDetail(SyllabusSection):
    body: str
    # Empty when the file's layout cannot be read; `body` is shown then.
    blocks: list[Block] = []


class CourseRow(BaseModel):
    id: UUID
    semester: int
    code: str | None
    name: str | None
    credits: Num | None
    status: CourseStatus
    section_ids: list[UUID]


class Keyword(BaseModel):
    word: str
    count: int


class EvidenceOut(BaseModel):
    course_id: UUID
    code: str | None
    name: str | None
    semester: int | None
    credits: Num | None
    source: Literal["syllabus", "name"]
    strength: Literal["strong", "weak"]
    keywords: list[Keyword]
    rationale: str


class AreaOut(BaseModel):
    key: str
    label: str
    # Credits of the courses listed, where known.
    credits: Num | None
    credits_missing: int
    evidence: list[EvidenceOut]


class SyllabusFile(BaseModel):
    id: UUID
    title: str
    extraction: Literal["none", "queued", "done", "no_template", "failed"]
    note: str | None
    sections: int


class SyllabusCounts(BaseModel):
    sections: int
    linked: int
    to_confirm: int
    unmatched: int
    courses: int
    courses_covered: int
    courses_missing: int


class SyllabusOverview(BaseModel):
    files: list[SyllabusFile]
    sections: list[SyllabusSection]
    courses: list[CourseRow]
    areas: list[AreaOut]
    counts: SyllabusCounts


class AreaChoice(BaseModel):
    key: str
    label: str
