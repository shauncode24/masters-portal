"""Request and response models for universities, applications, tasks and the calendar."""

from datetime import date, datetime, time
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field

from .schemas_profile import Input, LongText, Num, Text

Country = Literal["us", "de"]
Term = Literal["spring", "summer", "fall", "winter"]
Currency = Literal["INR", "USD", "EUR"]
Period = Literal["year", "semester", "total"]
Route = Literal["direct", "uni_assist"]
Status = Literal[
    "interested", "shortlisted", "researching", "preparing", "submitted",
    "under_review", "decision", "archived",
]
RequirementKind = Literal["cgpa", "test", "document", "subject_area", "other"]
SourceKind = Literal["official", "third_party", "ai"]
Verdict = Literal["met", "not_met", "verify", "unspecified"]
Decision = Literal["admitted", "waitlisted", "rejected"]
Response = Literal["pending", "accepted", "declined"]
Priority = Literal["low", "normal", "high"]
Category = Literal[
    "application", "document", "test", "lor", "fee", "visa", "accommodation", "travel", "other"
]
Recurrence = Literal["none", "daily", "weekly", "monthly"]
Url = Annotated[str, Field(max_length=500)]
Money = Annotated[Num, Field(ge=0, le=100000000)]

STAGES: tuple[Status, ...] = (
    "interested", "shortlisted", "researching", "preparing", "submitted",
    "under_review", "decision", "archived",
)


# Inputs -----------------------------------------------------------------------


class ProgrammeIn(Input):
    """Used to create a programme, and, with only the fields to change, to edit one."""

    university_name: Text | None = None
    country: Country | None = None
    city: Text | None = None
    website: Url | None = None
    name: Text | None = None
    degree: Text | None = None
    discipline: Text | None = None
    specialization: Text | None = None
    duration_months: Annotated[int, Field(ge=1, le=120)] | None = None
    language: Text | None = None
    intake_term: Term | None = None
    intake_year: Annotated[int, Field(ge=2024, le=2040)] | None = None
    tuition_amount: Money | None = None
    tuition_currency: Currency | None = None
    tuition_period: Period | None = None
    fees_note: LongText | None = None
    route: Route | None = None
    opens_on: date | None = None
    deadline: date | None = None
    official_url: Url | None = None
    notes: LongText | None = None
    recheck: bool | None = None
    status: Status | None = None


class RequirementIn(Input):
    kind: RequirementKind | None = None
    label: Text | None = None
    test_name: Text | None = None
    min_value: Annotated[Num, Field(ge=0, le=10000)] | None = None
    document_slot: Text | None = None
    subject_area: Text | None = None
    waived: bool | None = None
    source_url: Url | None = None
    source_kind: SourceKind | None = None
    verified_on: date | None = None
    evidence: LongText | None = None


class ApplicationIn(Input):
    status: Status | None = None
    status_note: Text | None = None
    portal_url: Url | None = None
    fee_amount: Money | None = None
    fee_currency: Currency | None = None
    submitted_on: date | None = None
    reference: Text | None = None
    notes: LongText | None = None


class OfferIn(Input):
    decision: Decision | None = None
    received_on: date | None = None
    conditions: LongText | None = None
    response_deadline: date | None = None
    scholarship: Text | None = None
    response: Response | None = None


class TimelineIn(Input):
    # False makes only the deadline task.
    full: bool = True


class TaskIn(Input):
    title: Text | None = None
    notes: LongText | None = None
    due_date: date | None = None
    due_time: time | None = None
    timezone: Text | None = None
    remind_minutes: Annotated[int, Field(ge=0, le=100000)] | None = None
    priority: Priority | None = None
    category: Category | None = None
    recurrence: Recurrence | None = None
    recurrence_until: date | None = None
    application_id: UUID | None = None
    depends_on: list[UUID] | None = None


# Outputs ----------------------------------------------------------------------


class UniversityOut(BaseModel):
    id: UUID
    name: str
    country: Country
    city: str | None
    website: str | None


class Eligibility(BaseModel):
    met: int
    not_met: int
    verify: int
    unspecified: int
    total: int


class ProgrammeRow(BaseModel):
    id: UUID
    university: UniversityOut
    name: str
    degree: str | None
    discipline: str | None
    specialization: str | None
    duration_months: int | None
    language: str | None
    intake_term: Term | None
    intake_year: int | None
    tuition_amount: Num | None
    tuition_currency: Currency
    tuition_period: Period
    route: Route
    opens_on: date | None
    deadline: date | None
    days_left: int | None
    recheck: bool
    origin: Literal["manual", "research"]
    accepted: bool
    application_id: UUID
    status: Status
    eligibility: Eligibility


class RequirementOut(BaseModel):
    id: UUID
    kind: RequirementKind
    label: str
    test_name: str | None
    min_value: Num | None
    document_slot: str | None
    subject_area: str | None
    waived: bool
    source_url: str | None
    source_kind: SourceKind
    verified_on: date | None
    evidence: str | None
    verdict: Verdict
    message: str


class Check(BaseModel):
    code: Literal["missing", "expired", "unreadable", "incomplete"]
    message: str
    requirement_id: UUID | None = None


class HistoryOut(BaseModel):
    id: UUID
    from_status: Status | None
    to_status: Status
    note: str | None
    created_at: datetime


class OfferOut(BaseModel):
    id: UUID
    decision: Decision
    received_on: date | None
    conditions: str | None
    response_deadline: date | None
    scholarship: str | None
    response: Response


class TaskOut(BaseModel):
    id: UUID
    application_id: UUID | None
    title: str
    notes: str | None
    due_date: date
    due_time: time | None
    timezone: str
    remind_minutes: int | None
    priority: Priority
    category: Category
    recurrence: Recurrence
    recurrence_until: date | None
    done: bool
    depends_on: list[UUID]
    # Titles of the unfinished tasks this one waits for.
    blocked_by: list[str]
    programme: str | None = None


class ProgrammeDetail(ProgrammeRow):
    fees_note: str | None
    official_url: str | None
    notes: str | None
    portal_url: str | None
    fee_amount: Num | None
    fee_currency: Currency
    submitted_on: date | None
    reference: str | None
    application_notes: str | None
    requirements: list[RequirementOut]
    checks: list[Check]
    history: list[HistoryOut]
    offers: list[OfferOut]
    tasks: list[TaskOut]
    # No missing document and no unfinished task that blocks submission.
    ready: bool


class ProgrammeList(BaseModel):
    programmes: list[ProgrammeRow]
    pending: int


class TimelineOut(BaseModel):
    created: int
    skipped: int
    tasks: list[TaskOut]


class CalendarItem(BaseModel):
    key: str
    kind: Literal["task", "deadline", "opens", "test", "offer", "expense"]
    title: str
    subtitle: str | None
    date: date
    time: time | None
    timezone: str | None
    category: Category
    priority: Priority
    done: bool
    blocked: bool
    task_id: UUID | None
    programme_id: UUID | None
    country: Country | None
    to: str


class Reminder(BaseModel):
    task_id: UUID
    title: str
    due_date: date
    due_time: time | None
    timezone: str
    remind_at: datetime


class StageCount(BaseModel):
    status: Status
    count: int
    next_deadline: date | None


class Attention(BaseModel):
    key: str
    kind: Literal["warning", "upload", "clock", "setup"]
    title: str
    detail: str
    to: str
    action: str


class Summary(BaseModel):
    pipeline: list[StageCount]
    upcoming: list[CalendarItem]
    attention: list[Attention]
    open_tasks: int
