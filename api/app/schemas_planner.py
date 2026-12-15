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
    "under_review", "decision", "enrolled", "archived",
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
    "under_review", "decision", "enrolled", "archived",
)

CreditUnit = Literal["ects", "credit_hours"]
GpaScale = Literal["4", "10", "100", "de"]
Policy = Literal["required", "optional", "not_accepted"]
Thesis = Literal["thesis", "project", "either", "none"]
Internship = Literal["required", "optional", "none"]
FeeStatus = Literal["unpaid", "paid", "waived"]
DocKind = Literal[
    "sop", "cv", "transcripts", "degree_certificate", "lor", "passport", "aps", "language_scores",
    "motivation_letter", "portfolio", "writing_sample", "other",
]
DocStatus = Literal["not_started", "drafted", "final", "submitted"]
LorStatus = Literal["to_ask", "requested", "submitted", "declined"]
FundingKind = Literal["scholarship", "assistantship", "fellowship", "other"]
FundingPeriod = Literal["month", "semester", "year", "total"]
FundingStatus = Literal["considering", "applying", "applied", "awarded", "rejected"]
FitKind = Literal["core_course", "elective", "research_group", "lab", "professor"]
Interest = Literal["low", "medium", "high"]
Grade = Annotated[Num, Field(ge=0, le=1000)]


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
    # Identity
    logo_url: Url | None = None
    department: Text | None = None
    credits: Annotated[Num, Field(ge=0, le=1000)] | None = None
    credit_unit: CreditUnit | None = None
    # Admission policy
    min_gpa: Grade | None = None
    gpa_scale: GpaScale | None = None
    pass_grade: Grade | None = None
    grade_note: LongText | None = None
    background_note: LongText | None = None
    gre_policy: Policy | None = None
    gmat_policy: Policy | None = None
    test_note: LongText | None = None
    aps_required: bool | None = None
    work_experience_months: Annotated[int, Field(ge=0, le=240)] | None = None
    work_experience_note: LongText | None = None
    # Dates
    document_deadline: date | None = None
    lor_deadline: date | None = None
    test_score_deadline: date | None = None
    scholarship_deadline: date | None = None
    decision_date: date | None = None
    # Money
    semester_contribution: Money | None = None
    living_cost_monthly: Money | None = None
    funds_proof_amount: Money | None = None
    funds_note: LongText | None = None
    # Fit
    thesis_requirement: Thesis | None = None
    thesis_note: LongText | None = None
    internship_option: Internship | None = None
    internship_note: LongText | None = None
    fit_note: LongText | None = None
    # The application made with the programme
    portal_name: Text | None = None
    portal_url: Url | None = None
    portal_username: Text | None = None
    fee_amount: Money | None = None
    fee_currency: Currency | None = None
    fee_status: FeeStatus | None = None
    fee_paid_on: date | None = None
    reference: Text | None = None
    submitted_on: date | None = None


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
    section_min: Annotated[Num, Field(ge=0, le=10000)] | None = None
    validity_months: Annotated[int, Field(ge=1, le=120)] | None = None


class ApplicationIn(Input):
    status: Status | None = None
    status_note: Text | None = None
    portal_name: Text | None = None
    portal_url: Url | None = None
    portal_username: Text | None = None
    fee_amount: Money | None = None
    fee_currency: Currency | None = None
    fee_status: FeeStatus | None = None
    fee_paid_on: date | None = None
    submitted_on: date | None = None
    reference: Text | None = None
    notes: LongText | None = None


class DocumentItemIn(Input):
    kind: DocKind | None = None
    label: Text | None = None
    required: bool | None = None
    status: DocStatus | None = None
    note: LongText | None = None


class ChecklistIn(Input):
    # Adds the usual documents for the country that are not on the list yet.
    standard: bool = True


class RecommenderIn(Input):
    name: Text | None = None
    role: Text | None = None
    email: Text | None = None
    status: LorStatus | None = None
    requested_on: date | None = None
    due_on: date | None = None
    submitted_on: date | None = None
    note: LongText | None = None


class FundingIn(Input):
    name: Text | None = None
    kind: FundingKind | None = None
    amount: Money | None = None
    currency: Currency | None = None
    period: FundingPeriod | None = None
    deadline: date | None = None
    eligibility: LongText | None = None
    url: Url | None = None
    status: FundingStatus | None = None
    note: LongText | None = None


class FitItemIn(Input):
    kind: FitKind | None = None
    name: Text | None = None
    detail: LongText | None = None
    url: Url | None = None
    interest: Interest | None = None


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
    logo_url: str | None = None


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
    department: str | None = None
    credits: Num | None = None
    credit_unit: CreditUnit = "ects"
    # The latest decision, once there is one.
    outcome: Decision | None = None
    documents_done: int = 0
    documents_total: int = 0
    recommenders_done: int = 0
    recommenders_total: int = 0
    fee_status: FeeStatus = "unpaid"


class AdmissionCheck(BaseModel):
    key: str
    label: str
    verdict: Verdict
    message: str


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
    section_min: Num | None = None
    validity_months: int | None = None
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


class DocumentItemOut(BaseModel):
    id: UUID
    kind: DocKind
    label: str
    required: bool
    status: DocStatus
    note: str | None


class RecommenderOut(BaseModel):
    id: UUID
    name: str
    role: str | None
    email: str | None
    status: LorStatus
    requested_on: date | None
    due_on: date | None
    submitted_on: date | None
    note: str | None


class FundingOut(BaseModel):
    id: UUID
    name: str
    kind: FundingKind
    amount: Num | None
    currency: Currency
    period: FundingPeriod
    deadline: date | None
    eligibility: str | None
    url: str | None
    status: FundingStatus
    note: str | None


class FitItemOut(BaseModel):
    id: UUID
    kind: FitKind
    name: str
    detail: str | None
    url: str | None
    interest: Interest | None


class CostLine(BaseModel):
    key: str
    label: str
    amount: Num | None
    # Why a line is empty or how it was made.
    note: str | None = None


class CostEstimate(BaseModel):
    currency: Currency
    lines: list[CostLine]
    total: Num
    funding: Num
    net: Num
    # What is still unknown, so the total is never read as complete.
    missing: list[str]
    funds_proof: Num | None
    budget: Num | None
    # Whether the net cost is within the budget; null with no budget or an incomplete total.
    within_budget: bool | None
    budget_gap: Num | None


class KeyDate(BaseModel):
    key: str
    label: str
    date: date
    days_left: int


class ProgrammeDetail(ProgrammeRow):
    logo_url: str | None = None
    grade_converted: Num | None = None
    grade_how: str | None = None
    min_gpa: Num | None = None
    gpa_scale: GpaScale | None = None
    pass_grade: Num | None = None
    grade_note: str | None = None
    background_note: str | None = None
    gre_policy: Policy | None = None
    gmat_policy: Policy | None = None
    test_note: str | None = None
    aps_required: bool | None = None
    work_experience_months: int | None = None
    work_experience_note: str | None = None
    document_deadline: date | None = None
    lor_deadline: date | None = None
    test_score_deadline: date | None = None
    scholarship_deadline: date | None = None
    decision_date: date | None = None
    semester_contribution: Num | None = None
    living_cost_monthly: Num | None = None
    funds_proof_amount: Num | None = None
    funds_note: str | None = None
    thesis_requirement: Thesis | None = None
    thesis_note: str | None = None
    internship_option: Internship | None = None
    internship_note: str | None = None
    fit_note: str | None = None
    portal_name: str | None = None
    portal_username: str | None = None
    fee_paid_on: date | None = None
    admission_checks: list[AdmissionCheck] = []
    documents: list[DocumentItemOut] = []
    recommenders: list[RecommenderOut] = []
    funding: list[FundingOut] = []
    fit_items: list[FitItemOut] = []
    cost: CostEstimate | None = None
    key_dates: list[KeyDate] = []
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
