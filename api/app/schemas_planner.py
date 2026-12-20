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
# Shown as links, so only web addresses.
Url = Annotated[str, Field(max_length=500, pattern=r"^[Hh][Tt][Tt][Pp][Ss]?://\S+$")]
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
    "motivation_letter", "portfolio", "writing_sample", "school10", "school12", "syllabus", "other",
]
DocStatus = Literal["not_started", "drafted", "final"]
Submission = Literal["not_submitted", "submitted", "accepted"]
LorStatus = Literal["to_ask", "requested", "submitted", "declined"]
FundingKind = Literal["scholarship", "assistantship", "fellowship", "other"]
FundingPeriod = Literal["month", "semester", "year", "total"]
FundingStatus = Literal["considering", "applying", "applied", "awarded", "rejected"]
FitKind = Literal["core_course", "elective", "research_group", "lab", "professor"]
Interest = Literal["low", "medium", "high"]
Grade = Annotated[Num, Field(ge=0, le=1000)]


# Inputs -----------------------------------------------------------------------


Score = Annotated[Num, Field(ge=0, le=10000)]
# Minimum per part of an exam, by the part's name.
SectionMins = Annotated[dict[Annotated[str, Field(min_length=1, max_length=60)], Score], Field(max_length=12)]


class ExamIn(Input):
    """An exam the programme asks for, as typed on the programme form. The overall is never worked out."""

    # The requirement being edited; absent for a new one.
    id: UUID | None = None
    test_name: Annotated[str, Field(min_length=1, max_length=100)]
    min_value: Score | None = None
    section_mins: SectionMins = {}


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
    ranking: Annotated[int, Field(ge=1, le=10000)] | None = None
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
    # "Yes, mark it as sent even though things are still open."
    confirm_submit: bool | None = None
    # Every exam the programme asks for; null leaves them as they are, a list replaces them.
    exams: Annotated[list[ExamIn], Field(max_length=20)] | None = None


class RequirementIn(Input):
    # The day the owner checked a requirement only a person can judge.
    confirmed_on: date | None = None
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
    confirm_submit: bool | None = None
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
    # "accepted" is only ever set by the owner.
    submission: Submission | None = None
    note: LongText | None = None
    # The profile file used for this application (a statement of purpose, a letter).
    document_id: UUID | None = None


class ChecklistIn(Input):
    # Adds the usual documents for the country that are not on the list yet.
    standard: bool = True


class RecommenderIn(Input):
    # Attach a person already in your list; otherwise name, role and email find or make one.
    referee_id: UUID | None = None
    # The letter file from the profile.
    document_id: UUID | None = None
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
    # A course in your profile or a section of your syllabus this relates to.
    course_id: UUID | None = None
    section_id: UUID | None = None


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
    ranking: int | None = None


class Eligibility(BaseModel):
    met: int
    not_met: int
    verify: int
    unspecified: int
    total: int


class FitLine(BaseModel):
    key: str
    label: str
    message: str
    # Where to fix it: a path inside the app.
    to: str | None = None
    tab: str | None = None
    # The section inside that tab, when it is not the first one.
    sub: str | None = None


class ProfileFit(BaseModel):
    """What the profile already gives this programme and what it still needs."""

    have: list[FitLine] = []
    need: list[FitLine] = []


class Warn(BaseModel):
    key: str
    message: str
    tab: str | None = None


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
    # Nothing missing or unmet, no task waiting on another, every document and letter in.
    ready: bool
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
    fit: ProfileFit = ProfileFit()
    warnings: list[Warn] = []
    # Whether the programme starts in the intake chosen in preferences; null when either is missing.
    intake_match: bool | None = None
    # Whether the field of study appears in the programme's discipline, name or specialization.
    field_match: bool | None = None


class NextAction(BaseModel):
    label: str
    # The programme tab where it is done, and the section inside it.
    tab: str
    sub: str | None = None
    group: Literal["not_started", "in_progress", "ready", "waiting"] = "not_started"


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
    section_mins: dict[str, float] | None = None
    validity_months: int | None = None
    confirmed_on: date | None = None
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
    programme_id: UUID | None = None
    country: Country | None = None
    auto_done: bool = False
    # What is still undone behind a task made from the timeline; null when nothing is.
    evidence: str | None = None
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
    done_at: datetime | None = None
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
    submission: Submission = "not_submitted"
    # Worked out, never typed: whether there is a file for this item, and where it belongs.
    file: Literal["missing", "available"] = "missing"
    source: Literal["profile", "programme"] = "programme"
    # Why the owner has to look at it; null when nothing is wrong.
    attention: str | None = None
    note: str | None
    profile_slot: str | None = None
    status_source: Literal["manual", "auto"] = "manual"
    document_id: UUID | None = None
    document_title: str | None = None
    # Whether the profile holds the file this item needs; null when it has no profile file.
    have: bool | None = None


class RecommenderOut(BaseModel):
    id: UUID
    referee_id: UUID
    document_id: UUID | None = None
    document_title: str | None = None
    # The day to ask again, once a request has gone unanswered for a week.
    follow_up_on: date | None = None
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
    course_id: UUID | None = None
    section_id: UUID | None = None
    course_label: str | None = None
    section_title: str | None = None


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
    next_actions: list[NextAction] = []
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

class ProgrammeList(BaseModel):
    programmes: list[ProgrammeRow]
    pending: int


class TimelineOut(BaseModel):
    created: int
    skipped: int
    tasks: list[TaskOut]


class CalendarItem(BaseModel):
    key: str
    kind: Literal[
        "task", "deadline", "opens", "test", "offer", "expense", "letter", "passport", "intake", "visa"
    ]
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
    # 0 overdue, 1 due soon, 2 needs doing, 3 setup. Lower comes first.
    rank: int = 2


class Gap(BaseModel):
    """One missing thing that holds back several programmes."""

    key: str
    label: str
    count: int
    programmes: list[str]
    to: str | None = None


class Summary(BaseModel):
    # Applications not yet sent, and how many of them have every required document and letter.
    applications_open: int = 0
    applications_ready: int = 0
    pipeline: list[StageCount]
    upcoming: list[CalendarItem]
    attention: list[Attention]
    open_tasks: int
    offers_waiting: int = 0
    gaps: list[Gap] = []


class RefereeOut(BaseModel):
    id: UUID
    name: str
    role: str | None
    email: str | None
    attached: int


class PlanLine(BaseModel):
    key: str
    label: str
    detail: str | None = None
    # Whether it is ticked when the sheet opens.
    default: bool = True
    # Why it cannot be done yet, for example an amount that is not entered.
    blocked: str | None = None


class AcceptPlan(BaseModel):
    """What accepting or declining an offer would change. Nothing is applied until chosen."""

    application_id: UUID
    programme_id: UUID
    response: Response
    lines: list[PlanLine]


class AcceptChoice(Input):
    keys: list[str] = []


class MovePlan(BaseModel):
    programme_id: UUID
    to_country: Country
    keeps: list[str]
    changes: list[str]
    clears: list[str]


class MoveResult(BaseModel):
    programme_id: UUID
    country: Country


class SearchHit(BaseModel):
    key: str
    text: str
    detail: str | None = None
    to: str


class SearchGroup(BaseModel):
    title: str
    hits: list[SearchHit]


class ActivityOut(BaseModel):
    id: UUID
    action: str
    message: str
    created_at: datetime
    programme_id: UUID | None = None
    # Done by the app on its own, so it can be reviewed and undone.
    automatic: bool = False


# Visa, pre-departure and arrival ------------------------------------------------------------

VisaStatus = Literal["todo", "in_progress", "done", "not_needed"]
VisaPhase = Literal["before", "visa", "arrival"]


class VisaItemIn(Input):
    title: Text | None = None
    phase: VisaPhase | None = None
    status: VisaStatus | None = None
    due_date: date | None = None
    notes: LongText | None = None
    source_url: Url | None = None


class VisaItemOut(BaseModel):
    id: UUID
    country: Country
    template_key: str | None
    title: str
    phase: VisaPhase
    status: VisaStatus
    due_date: date | None
    notes: str | None
    source_url: str | None
    status_source: Literal["manual", "auto"]
    # Why the app ticked it, when it did.
    reason: str | None = None
    # Titles of the steps this one usually follows. A hint only.
    after: list[str] = []


class VisaList(BaseModel):
    country: Country
    items: list[VisaItemOut]
    # The date the dates are counted from, when an intake is chosen.
    intake_start: date | None = None
