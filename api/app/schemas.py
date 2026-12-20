from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

Country = Literal["us", "de"]
Term = Literal["spring", "summer", "fall", "winter"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Intake(Strict):
    term: Term
    year: int = Field(ge=2024, le=2040)


Currency = Literal["INR", "USD", "EUR"]


class Preferences(BaseModel):
    country: Country = "us"
    intake: dict[Country, Intake] = Field(default_factory=dict)
    # Where the user is considering, which is separate from the toggle above.
    countries: list[Country] = Field(default_factory=list)
    study_field: str | None = None
    budget_amount: int | None = None
    budget_currency: Currency = "INR"
    # The onboarding step to resume at; null once finished or never started.
    onboarding_step: str | None = None
    email_reminders: bool = False
    # Used where a currency or time zone has to be picked; null follows the country and the device.
    display_currency: Currency | None = None
    timezone: str | None = None
    # Weighted by credits, or the plain mean of the semester averages.
    cgpa_method: Literal["credits", "average"] = "credits"


class Me(BaseModel):
    user_id: UUID
    email: str
    display_name: str | None
    role: Literal["user", "admin"]
    preferences: Preferences
    consent_required: bool


class MeUpdate(Strict):
    display_name: str | None = Field(default=None, max_length=120)
    country: Country | None = None
    # Countries to change; a null value clears that country's intake.
    intake: dict[Country, Intake | None] | None = None
    countries: list[Country] | None = Field(default=None, max_length=2)
    study_field: str | None = Field(default=None, max_length=200)
    budget_amount: int | None = Field(default=None, ge=0, le=1_000_000_000)
    budget_currency: Currency | None = None
    onboarding_step: str | None = Field(default=None, max_length=40)
    email_reminders: bool | None = None
    display_currency: Currency | None = None
    timezone: str | None = Field(default=None, max_length=60)
    cgpa_method: Literal["credits", "average"] | None = None


class ConsentIn(Strict):
    version: str = Field(min_length=1, max_length=40)


class Job(BaseModel):
    id: UUID
    kind: str
    status: Literal["queued", "running", "succeeded", "failed"]
    progress: int
    error: str | None
    created_at: datetime
    updated_at: datetime


class AccountDeletion(Strict):
    confirm_email: str


class Health(BaseModel):
    status: Literal["ok", "degraded"]
    database: bool
