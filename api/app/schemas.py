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


class Preferences(BaseModel):
    country: Country = "us"
    intake: dict[Country, Intake] = Field(default_factory=dict)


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
