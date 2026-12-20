"""Request and response models for the profile and its documents."""

from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer, field_validator

Level = Literal["school10", "school12", "bachelor"]
PercentageRule = Literal["all", "marked", "best_of"]
GpaLabel = Literal["SGPA", "SGPI", "CGPA"]
ApsStatus = Literal["not_started", "applied", "received"]
ExperienceKind = Literal["experience", "project"]

# Sent as a plain string such as "80" or "8.67", never in exponent form.
Num = Annotated[
    Decimal,
    PlainSerializer(lambda v: format(v.normalize(), "f"), return_type=str, when_used="json"),
]
Marks = Annotated[Num, Field(ge=0, le=100000)]
Points = Annotated[Num, Field(ge=0, le=1000)]
Text = Annotated[str, Field(max_length=200)]
LongText = Annotated[str, Field(max_length=4000)]
Year = Annotated[int, Field(ge=1950, le=2040)]


class Input(BaseModel):
    """Forms send empty strings for empty fields; they mean "no value"."""

    model_config = ConfigDict(extra="forbid")

    @field_validator("*", mode="before")
    @classmethod
    def blank_is_none(cls, value):
        if isinstance(value, str):
            return value.strip() or None
        return value


# Inputs -----------------------------------------------------------------------


class PersonalIn(Input):
    legal_name: Text | None = None
    preferred_name: Text | None = None
    date_of_birth: date | None = None
    phone: Text | None = None
    contact_email: Text | None = None
    address: LongText | None = None
    residence_country: Text | None = None
    nationality: Text | None = None
    passport_number: Annotated[str, Field(max_length=40)] | None = None
    passport_country: Text | None = None
    passport_issue_date: date | None = None
    passport_expiry_date: date | None = None


class SubjectIn(Input):
    id: UUID | None = None
    code: Text | None = None
    name: Text
    marks: Marks | None = None
    maximum: Marks | None = None
    grade: Text | None = None
    counts: bool = True


class EducationIn(Input):
    institution: Text | None = None
    board: Text | None = None
    stream: Text | None = None
    start_year: Year | None = None
    end_year: Year | None = None
    percentage_rule: PercentageRule = "all"
    best_n: Annotated[int, Field(ge=1, le=40)] | None = None
    printed_percentage: Annotated[Num, Field(ge=0, le=100)] | None = None
    gpa_label: GpaLabel = "SGPA"
    total_semesters: Annotated[int, Field(ge=1, le=16)] | None = None
    printed_cgpa: Points | None = None
    subjects: Annotated[list[SubjectIn], Field(max_length=60)] = []


class CourseIn(Input):
    id: UUID | None = None
    code: Text | None = None
    name: Text
    grade: Text | None = None
    marks: Marks | None = None
    maximum: Marks | None = None
    credits: Points | None = None
    grade_points: Points | None = None


class SemesterIn(Input):
    printed_gpa: Points | None = None
    courses: Annotated[list[CourseIn], Field(max_length=60)] = []


class GradeEntry(Input):
    grade: Annotated[str, Field(max_length=10)]
    points: Points


class GradingScaleIn(Input):
    entries: Annotated[list[GradeEntry], Field(max_length=40)]


class Section(Input):
    name: Text
    score: Text | None = None


class TestIn(Input):
    name: Annotated[str, Field(max_length=60)]
    test_date: date | None = None
    expiry_date: date | None = None
    score: Annotated[str, Field(max_length=40)] | None = None
    sections: Annotated[list[Section], Field(max_length=12)] = []
    use_score: bool = False


class ApsIn(Input):
    status: ApsStatus | None = None
    applied_on: date | None = None
    issued_on: date | None = None
    certificate_number: Text | None = None


class ExperienceIn(Input):
    kind: ExperienceKind
    title: Text
    # Only for work experience.
    employment_type: Literal["job", "internship"] | None = None
    organisation: Text | None = None
    role: Text | None = None
    start_date: date | None = None
    end_date: date | None = None
    description: LongText | None = None
    outcomes: LongText | None = None
    # The text of a project's README, if kept.
    readme: LongText | None = None
    # Only web addresses: these are shown as links.
    links: Annotated[
        list[Annotated[str, Field(max_length=500, pattern=r"^https?://\S+$")]], Field(max_length=10)
    ] = []


class ConfirmIn(Input):
    record_type: Literal["education", "subject", "semester", "course", "test", "aps"]
    record_id: UUID


# Outputs -----------------------------------------------------------------------


class CalcFlag(BaseModel):
    code: str
    message: str


class Calc(BaseModel):
    value: Num | None
    credits: Num | None = None
    flags: list[CalcFlag]


class Personal(BaseModel):
    legal_name: str | None = None
    preferred_name: str | None = None
    date_of_birth: date | None = None
    phone: str | None = None
    contact_email: str | None = None
    address: str | None = None
    residence_country: str | None = None
    nationality: str | None = None
    passport_number: str | None = None
    passport_country: str | None = None
    passport_issue_date: date | None = None
    passport_expiry_date: date | None = None


class Passport(BaseModel):
    status: Literal["valid", "expiring", "expired"]
    # The passport should still be valid on this day.
    needed_until: date


class SubjectOut(BaseModel):
    id: UUID
    code: str | None
    name: str | None
    marks: Num | None
    maximum: Num | None
    grade: str | None
    counts: bool


class EducationOut(BaseModel):
    id: UUID
    level: Level
    institution: str | None
    board: str | None
    stream: str | None
    start_year: int | None
    end_year: int | None
    percentage_rule: PercentageRule
    best_n: int | None
    printed_percentage: Num | None
    gpa_label: GpaLabel
    total_semesters: int | None
    printed_cgpa: Num | None
    subjects: list[SubjectOut]
    # Only for the school levels.
    percentage: Calc | None


class CourseOut(BaseModel):
    id: UUID
    code: str | None
    name: str | None
    grade: str | None
    marks: Num | None
    maximum: Num | None
    credits: Num | None
    grade_points: Num | None


class SemesterOut(BaseModel):
    id: UUID
    number: int
    printed_gpa: Num | None
    courses: list[CourseOut]
    gpa: Calc


class GradeOut(BaseModel):
    grade: str
    points: Num


class SectionOut(BaseModel):
    name: str
    score: str | None


class TestOut(BaseModel):
    id: UUID
    name: str
    test_date: date | None
    expiry_date: date | None
    score: str | None
    sections: list[SectionOut]
    use_score: bool
    expired: bool


class Aps(BaseModel):
    status: ApsStatus | None = None
    applied_on: date | None = None
    issued_on: date | None = None
    certificate_number: str | None = None


class ExperienceOut(BaseModel):
    id: UUID
    kind: ExperienceKind
    title: str
    employment_type: Literal["job", "internship"] | None
    organisation: str | None
    role: str | None
    start_date: date | None
    end_date: date | None
    description: str | None
    outcomes: str | None
    readme: str | None
    links: list[str]


class Provenance(BaseModel):
    record_type: str
    record_id: UUID
    field: str
    source: Literal["manual", "extracted", "external"]
    confirmed: bool
    document_id: UUID | None
    page: int | None
    valid: bool


class Document(BaseModel):
    id: UUID
    slot: str
    title: str
    filename: str
    mime_type: str
    size_bytes: int
    page_count: int
    superseded: bool
    extraction: Literal["none", "queued", "done", "no_template", "failed"]
    extraction_note: str | None
    created_at: datetime


class SectionStatus(BaseModel):
    key: str
    label: str
    status: Literal["complete", "partial", "empty"]


class UploadSlot(BaseModel):
    slot: str
    label: str
    uploaded: bool


class Profile(BaseModel):
    personal: Personal
    passport: Passport | None = None
    educations: list[EducationOut]
    semesters: list[SemesterOut]
    cgpa: Calc
    grading_scale: list[GradeOut]
    tests: list[TestOut]
    aps: Aps
    experiences: list[ExperienceOut]
    provenance: list[Provenance]
    documents: list[Document]
    sections: list[SectionStatus]
    uploads: list[UploadSlot]


class DocumentIn(Input):
    title: Text


class Link(BaseModel):
    url: str


class RegionIn(Input):
    """A box on a page, as fractions of its width and height."""

    page: Annotated[int, Field(ge=1, le=500)]
    x: Annotated[float, Field(ge=0, le=1)]
    y: Annotated[float, Field(ge=0, le=1)]
    width: Annotated[float, Field(gt=0, le=1)]
    height: Annotated[float, Field(gt=0, le=1)]


class RegionText(BaseModel):
    text: str


class ExtractedField(BaseModel):
    label: str
    value: str
    page: int
    status: Literal["applied", "kept", "invalid"]
    message: str | None
