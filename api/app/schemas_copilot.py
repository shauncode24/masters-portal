"""Request and response models for the AI Copilot."""

from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field

from .schemas_planner import Category, Country, Money, Period, Priority, Term, Url
from .schemas_profile import Input, Num, Text

InstantKind = Literal["due", "missing", "budget", "visa"]
MessageKind = Literal["chat", "instant", "facts", "summary"]
ProposalStatus = Literal["open", "added", "dismissed"]
SuggestedKind = Literal["cgpa", "test", "other"]
Timezone = Annotated[str, Field(max_length=60)]


class Switches(BaseModel):
    """What may be shared with the AI beyond programmes, deadlines and stages."""

    academics: bool = False
    money: bool = False
    notes: bool = False


class CopilotStatus(BaseModel):
    # Whether this account may use the AI, whether it has agreed, and whether the server has a key.
    allowed: bool
    consented: bool
    configured: bool
    switches: Switches
    # AI requests left today; instant answers do not count.
    remaining: int
    daily_limit: int


class SettingsIn(Input):
    enabled: bool | None = None
    academics: bool | None = None
    money: bool | None = None
    notes: bool | None = None


class Source(BaseModel):
    ref: str
    label: str
    to: str


class TaskProposal(BaseModel):
    title: str
    due_date: date | None = None
    priority: Priority = "normal"
    category: Category = "other"
    programme_id: UUID | None = None


class RequirementProposal(BaseModel):
    kind: SuggestedKind
    label: str
    min_value: Num | None = None
    test_name: str | None = None
    quote: str
    source_url: str | None = None


class ProgrammeProposal(BaseModel):
    """A university and programme read from what the user typed, waiting for their yes."""

    university_name: str
    country: Country
    name: str | None = None
    degree: str | None = None
    city: str | None = None
    intake_term: Term | None = None
    intake_year: int | None = None
    deadline: date | None = None
    tuition_amount: Num | None = None
    tuition_period: Period | None = None
    fee_amount: Num | None = None
    official_url: str | None = None


class Proposal(BaseModel):
    id: UUID
    kind: Literal["task", "requirement", "programme"]
    status: ProposalStatus
    programme_id: UUID | None = None
    task: TaskProposal | None = None
    requirement: RequirementProposal | None = None
    programme: ProgrammeProposal | None = None


class Message(BaseModel):
    id: UUID
    role: Literal["user", "assistant"]
    kind: MessageKind
    content: str
    sources: list[Source] = []
    # Whether "What the AI saw" has something to show.
    was_sent: bool = False
    proposals: list[Proposal] = []
    created_at: datetime


class Conversation(BaseModel):
    id: UUID
    title: str
    updated_at: datetime


class ConversationDetail(Conversation):
    messages: list[Message]


class Page(Input):
    """Where the question was asked from."""

    programme_id: UUID | None = None
    screen: Literal["finance", "visa"] | None = None


class SendIn(Input):
    conversation_id: UUID | None = None
    text: Annotated[str, Field(max_length=2000)]
    page: Page | None = None
    timezone: Timezone | None = None


class InstantIn(Input):
    conversation_id: UUID | None = None
    kind: InstantKind
    timezone: Timezone | None = None


class SummaryIn(Input):
    conversation_id: UUID | None = None
    timezone: Timezone | None = None


class PasteIn(Input):
    text: Annotated[str, Field(max_length=20000)]
    source_url: Url | None = None


class ProposalEdit(Input):
    """The card as the user left it when pressing Add."""

    title: Text | None = None
    due_date: date | None = None
    priority: Priority | None = None
    category: Category | None = None
    programme_id: UUID | None = None
    kind: SuggestedKind | None = None
    label: Text | None = None
    min_value: Annotated[Num, Field(ge=0, le=10000)] | None = None
    test_name: Text | None = None
    timezone: Timezone | None = None
    # A programme card.
    university_name: Text | None = None
    name: Text | None = None
    degree: Text | None = None
    city: Text | None = None
    intake_term: Term | None = None
    intake_year: Annotated[int, Field(ge=2024, le=2040)] | None = None
    deadline: date | None = None
    tuition_amount: Money | None = None
    tuition_period: Period | None = None
    fee_amount: Money | None = None
    official_url: Url | None = None


class SentToAi(BaseModel):
    """Exactly what left the server for one answer."""

    messages: list[dict]
