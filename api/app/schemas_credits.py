"""Shapes for German credit matching: the user's settings, their courses and a programme's rules."""

from datetime import date
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

from .schemas import Strict

Method = Literal["proportional", "contact_hours", "course_count"]
Kind = Literal["theory", "lab", "project", "thesis", "non_academic"]
CourseStatus = Literal["completed", "in_progress", "failed"]
Level = Literal["introductory", "standard"]


class CreditSettings(Strict):
    total_credits: Decimal | None = Field(default=None, gt=0, le=1000)
    # The user's override; empty means it follows from the length of the degree.
    target_ects: int | None = Field(default=None, ge=60, le=360)
    method: Method = "proportional"
    weeks: int = Field(default=15, ge=1, le=30)
    multiplier: Decimal = Field(default=Decimal("2.5"), ge=1, le=5)
    hours_per_ects: Decimal = Field(default=Decimal(30), ge=20, le=40)
    honours: Literal["base", "earned"] = "base"
    total_courses: int | None = Field(default=None, ge=1, le=200)


class TopicShare(Strict):
    topic: str
    share: Decimal = Field(gt=0, le=1)


class CourseUnit(Strict):
    title: str = Field(min_length=1, max_length=2000)
    hours: Decimal = Field(gt=0, le=200)
    topics: list[str] = Field(default_factory=list, max_length=10)


class Repeat(BaseModel):
    """How much of a course another one already taught."""

    percent: Decimal
    of: str | None


class CourseFactIn(Strict):
    """Only the fields sent are changed. A null goes back to what the app works out."""

    kind: Kind | None = None
    status: CourseStatus | None = None
    weekly_hours: Decimal | None = Field(default=None, ge=0, le=60)
    ects_override: Decimal | None = Field(default=None, ge=0, le=60)
    topics: list[TopicShare] | None = Field(default=None, max_length=30)
    level: Level | None = None
    repeat_percent: Decimal | None = Field(default=None, ge=0, le=100)
    # Sending units works out the topic shares from their hours.
    units: list[CourseUnit] | None = Field(default=None, max_length=30)

    @model_validator(mode="after")
    def shares_fit(self):
        if self.topics is not None:
            if sum(t.share for t in self.topics) > 1:
                raise ValueError("The shares of one course cannot add up to more than 100%.")
            if len({t.topic for t in self.topics}) != len(self.topics):
                raise ValueError("List each topic once.")
        return self


class TopicChoice(BaseModel):
    key: str
    label: str


class CourseCredit(BaseModel):
    course_id: UUID
    semester: int
    code: str | None
    name: str | None
    credits: Decimal | None
    kind: Kind
    status: CourseStatus
    weekly_hours: Decimal | None
    ects_override: Decimal | None
    ects: Decimal | None
    # Confirmed by the user; null until then.
    topics: list[TopicShare] | None
    suggested: list[TopicShare]
    suggested_from: str
    has_syllabus: bool
    level: Level
    # What the user set, and what counts: theirs, or else what the syllabi show.
    repeat_percent: Decimal | None
    repeats: Repeat | None
    units: list[CourseUnit]


class Formula(BaseModel):
    """label = top over bottom = result."""

    label: str
    top: str
    bottom: str
    result: str


class CreditOverview(BaseModel):
    settings: CreditSettings
    # What the degree counts as, and where that comes from.
    degree_ects: int
    degree_ects_from: str
    # The conversion in one sentence, for the screen.
    conversion: str
    # The same as a fraction; empty while a setting is missing.
    formula: Formula | None
    topics: list[TopicChoice]
    courses: list[CourseCredit]
    completed_ects: Decimal
    in_progress_ects: Decimal
    notes: list[str]


class ModuleRule(Strict):
    """A module the programme requires, matched topic by topic."""

    name: str = Field(min_length=1, max_length=200)
    ects: Decimal = Field(gt=0, le=60)
    keywords: list[str] = Field(min_length=1, max_length=60)


class AreaRule(Strict):
    name: str = Field(min_length=1, max_length=120)
    min_ects: Decimal = Field(ge=0, le=300)
    topics: list[str] = Field(default_factory=list, max_length=40)
    # Counted towards the programme's limit on missing core credits.
    core: bool = False
    conditions_allowed: bool = True
    # Also counts what earlier areas do not need.
    takes_surplus: bool = False
    points: Decimal | None = Field(default=None, ge=0, le=200)
    modules: list[ModuleRule] = Field(default_factory=list, max_length=40)


class PointsRule(Strict):
    area_mode: Literal["all_or_nothing", "proportional"] = "all_or_nothing"
    grade_max: Decimal | None = Field(default=None, ge=0, le=200)
    # Points start for a German grade better (lower) than this.
    grade_better_than: Decimal | None = Field(default=None, ge=1, le=5)
    grade_step: Decimal | None = Field(default=None, gt=0, le=3)
    grade_per_step: Decimal = Field(default=Decimal(1), gt=0, le=100)
    part_step_counts: bool = False
    pass_at: Decimal | None = Field(default=None, ge=0, le=500)
    fail_below: Decimal | None = Field(default=None, ge=0, le=500)
    # The second stage: what letters, essay, test or interview can add, and the score then needed.
    other_max: Decimal | None = Field(default=None, ge=0, le=500)
    final_pass_at: Decimal | None = Field(default=None, ge=0, le=500)


class CreditRules(Strict):
    degree_ects: int | None = Field(default=None, ge=60, le=360)
    min_degree_ects: int | None = Field(default=None, ge=0, le=360)
    method: Method | None = None
    hours_per_ects: Decimal | None = Field(default=None, ge=20, le=40)
    split_courses: bool = True
    areas: list[AreaRule] = Field(default_factory=list, max_length=30)
    max_core_missing: Decimal | None = Field(default=None, gt=0, le=300)
    conditional: Literal["unknown", "allowed", "none"] = "unknown"
    conditional_max: Decimal | None = Field(default=None, ge=0, le=300)
    pass_grade: Decimal | None = Field(default=None, ge=0, le=100)
    grade_decimals: Literal[1, 2] = 2
    points: PointsRule | None = None
    # Share of a module's topics, and of its ECTS, that must be covered.
    module_threshold: int = Field(default=50, ge=1, le=100)
    # A module that falls short still counts the part that is covered.
    module_partial: bool = False
    overlap: Literal["show", "discount"] = "show"
    count_introductory: bool = True
    # The grade is worked out from the best courses adding up to this many ECTS.
    grade_best_ects: Decimal | None = Field(default=None, gt=0, le=360)
    min_transcript_ects: Decimal | None = Field(default=None, gt=0, le=360)
    source_url: str | None = Field(default=None, max_length=1000)
    checked_on: date | None = None
    notes: str | None = Field(default=None, max_length=4000)


class AreaCourse(BaseModel):
    label: str
    ects: Decimal
    in_progress: bool
    # For the course-to-area form.
    code: str | None = None
    name: str | None = None
    semester: int | None = None
    grade: str | None = None
    credits: Decimal | None = None
    weekly_hours: Decimal | None = None
    keywords: str = ""


class ModuleResult(BaseModel):
    name: str
    ects: Decimal
    coverage: int
    met: bool
    # Met only because of courses still running.
    if_passed: bool
    missing: Decimal
    found: list[str]
    absent: list[str]
    courses: list[str]


class AreaResult(BaseModel):
    name: str
    min_ects: Decimal
    completed: Decimal
    in_progress: Decimal
    missing: Decimal
    courses: list[AreaCourse]
    modules: list[ModuleResult] = Field(default_factory=list)
    # Enough only if the courses still running are passed.
    if_passed: bool = False


class PointsResult(BaseModel):
    curriculum: Decimal
    grade: Decimal | None
    total: Decimal
    verdict: Literal["pass", "second_stage", "fail", "unknown"]
    message: str


Outcome = Literal[
    "no_rules", "cannot_tell", "sufficient", "sufficient_if_passed", "may_be_conditional", "short",
    "short_beyond_limit",
]


class CreditSummary(BaseModel):
    """One German programme's standing, for its card in the list."""

    programme_id: UUID
    outcome: Outcome
    message: str
    total_missing: Decimal
    areas_met: int
    areas_total: int


class CreditMatch(BaseModel):
    rules: CreditRules
    outcome: Outcome
    message: str
    degree_ects: int
    total_missing: Decimal
    german_grade: Decimal | None
    areas: list[AreaResult]
    points: PointsResult | None
    # Courses that could change the result: no confirmed topics, or no ECTS.
    unreviewed: list[str]
    notes: list[str]
    topics: list[TopicChoice]
    # Other German programmes with rules, to copy from.
    sources: list[TopicChoice]
