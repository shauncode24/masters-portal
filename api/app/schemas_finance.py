"""Request and response models for finance."""

from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field

from .schemas_planner import Country
from .schemas_profile import Input, LongText, Num, Text

Currency = Literal["INR", "USD", "EUR"]
Stage = Literal["application", "admission", "visa", "relocation", "study"]
Category = Literal[
    "application_fee", "test", "documents", "deposit", "tuition", "visa_fee", "blocked_account",
    "insurance", "housing", "flight", "living", "books", "other",
]
ExpenseStatus = Literal["estimated", "planned", "due", "paid"]
Recurrence = Literal["none", "monthly", "quarterly", "yearly"]
Scope = Literal["overall", "stage", "country", "university"]
Horizon = Literal["sem1", "year1", "all"]
Money = Annotated[Num, Field(ge=0, le=1000000000)]

STAGES: tuple[Stage, ...] = ("application", "admission", "visa", "relocation", "study")

# The stage a category usually belongs to; the form suggests it and the user may change it.
DEFAULT_STAGE: dict[str, Stage] = {
    "application_fee": "application", "test": "application", "documents": "application",
    "deposit": "admission", "tuition": "study", "visa_fee": "visa", "blocked_account": "visa",
    "insurance": "visa", "housing": "relocation", "flight": "relocation", "living": "study",
    "books": "study", "other": "application",
}


class ExpenseIn(Input):
    title: Text | None = None
    category: Category | None = None
    stage: Stage | None = None
    amount: Money | None = None
    currency: Currency | None = None
    expense_date: date | None = None
    status: ExpenseStatus | None = None
    notes: LongText | None = None
    recurrence: Recurrence | None = None
    recurrence_until: date | None = None
    country: Country | None = None
    university_id: UUID | None = None
    application_id: UUID | None = None


class BudgetIn(Input):
    scope: Scope
    scope_key: Text | None = None
    amount: Money | None = None
    currency: Currency = "INR"


class RateIn(Input):
    base: Currency
    quote: Currency
    rate: Annotated[Num, Field(gt=0, le=1000000)]
    rate_date: date | None = None


class StarterIn(Input):
    country: Country


class Converted(BaseModel):
    amount: Num | None
    rate: Num | None
    rate_date: date | None
    source: str | None
    # Fixed when the expense was paid.
    locked: bool


class ExpenseOut(BaseModel):
    id: UUID
    title: str
    category: Category
    stage: Stage
    amount: Num | None
    currency: Currency
    expense_date: date
    status: ExpenseStatus
    notes: str | None
    recurrence: Recurrence
    recurrence_until: date | None
    country: Country | None
    university_id: UUID | None
    application_id: UUID | None
    university: str | None
    converted: Converted


class ExpenseList(BaseModel):
    currency: Currency
    expenses: list[ExpenseOut]
    # Amounts that could not be converted because no rate is stored.
    unconverted: int


class StageRow(BaseModel):
    stage: Stage
    paid: Num
    committed: Num
    estimate: Num
    budget: Num | None
    count: int


class CategoryRow(BaseModel):
    category: Category
    total: Num


class MonthRow(BaseModel):
    month: str
    paid: Num
    upcoming: Num


class Unknown(BaseModel):
    key: str
    title: str
    detail: str
    stage: Stage
    expense_id: UUID | None = None
    programme_id: UUID | None = None


class Payment(BaseModel):
    id: UUID
    title: str
    date: date
    status: ExpenseStatus
    amount: Num | None
    currency: Currency
    converted: Num | None
    overdue: bool


class ScopeRow(BaseModel):
    scope: Scope
    scope_key: str
    label: str
    estimate: Num
    budget: Num | None


class Insight(BaseModel):
    key: str
    tone: Literal["good", "warning", "danger", "neutral"]
    code: Literal[
        "over_stage", "over_total", "budget_used", "unknown", "overdue", "biggest", "rates_missing",
        "no_budget", "empty",
    ]
    stage: Stage | None = None
    category: Category | None = None
    amount: Num | None = None
    percent: int | None = None
    count: int | None = None


class FinanceSummary(BaseModel):
    currency: Currency
    horizon: Horizon
    horizon_end: date | None
    country: Country | None
    total: Num
    paid: Num
    committed: Num
    budget: Num | None
    budget_from_preferences: bool
    stages: list[StageRow]
    categories: list[CategoryRow]
    months: list[MonthRow]
    unknown: list[Unknown]
    upcoming: list[Payment]
    scopes: list[ScopeRow]
    insights: list[Insight]
    unconverted: int
    rates_stale: bool
    rates_date: date | None


class BudgetOut(BaseModel):
    id: UUID
    scope: Scope
    scope_key: str
    label: str
    amount: Num
    currency: Currency
    converted: Num | None
    estimate: Num


class BudgetList(BaseModel):
    currency: Currency
    budgets: list[BudgetOut]


class RateOut(BaseModel):
    base: Currency
    quote: Currency
    rate: Num
    rate_date: date | None
    source: str


class RateList(BaseModel):
    rates: list[RateOut]
    stale: bool
    latest: date | None
    # Set when the last attempt to reach the rate service failed.
    error: str | None = None


class ProgrammeCost(BaseModel):
    programme_id: UUID
    name: str
    university: str
    status: str
    tuition_total: Num | None
    application_fee: Num | None
    linked: Num
    living: Num | None
    contribution: Num | None = None
    # Funding marked awarded, over the whole programme. Shown as a note, never netted from totals.
    funding: Num | None = None
    total: Num
    missing: list[Literal["tuition", "duration", "fee", "rate", "living"]]
    cheapest: bool


class ProgrammeCosts(BaseModel):
    currency: Currency
    living_monthly: Num
    programmes: list[ProgrammeCost]
    budget: Num | None


class Imported(BaseModel):
    created: int
