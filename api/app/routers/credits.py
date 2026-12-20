"""German credit matching: your credits and topics, and each programme's rules."""

from datetime import date
from uuid import UUID

from fastapi import APIRouter, Request

from .. import clock, countries
from ..db import Conn
from ..deps import CurrentUser, User, UserDb
from ..schemas_credits import CourseFactIn, CreditMatch, CreditOverview, CreditRules, CreditSettings, CreditSummary
from ..services import account, context, credits

router = APIRouter(tags=["credits"])


def _active(db: Conn, user: CurrentUser) -> str:
    return account.get_me(db, user.id, user.email).preferences.country


def _german(db: Conn, user: CurrentUser) -> None:
    countries.require("de", _active(db, user), "match credits")


@router.get("/credits")
def read_credits(user: User, db: UserDb) -> CreditOverview:
    _german(db, user)
    return credits.overview(db, user.id)


@router.put("/credits/settings")
def save_credit_settings(data: CreditSettings, user: User, db: UserDb) -> CreditOverview:
    _german(db, user)
    credits.save_settings(db, user.id, data)
    return credits.overview(db, user.id)


@router.patch("/credits/courses/{course_id}")
def save_course_facts(course_id: UUID, data: CourseFactIn, user: User, db: UserDb) -> CreditOverview:
    _german(db, user)
    credits.save_course(db, user.id, course_id, data)
    return credits.overview(db, user.id)


@router.post("/credits/confirm-suggestions")
def confirm_suggestions(user: User, db: UserDb) -> CreditOverview:
    _german(db, user)
    credits.confirm_suggested(db, user.id)
    return credits.overview(db, user.id)


@router.get("/credit-summaries")
def read_summaries(request: Request, user: User, db: UserDb) -> list[CreditSummary]:
    _german(db, user)
    facts, _ = context.build(request, db, user.id, user.email)
    return credits.summaries(db, user.id, facts, clock.today())


def _match(request: Request, db: Conn, user: CurrentUser, programme_id: UUID) -> CreditMatch:
    facts, _ = context.build(request, db, user.id, user.email)
    return credits.match(db, user.id, programme_id, facts, clock.today())


@router.get("/programmes/{programme_id}/credit-match")
def read_match(programme_id: UUID, request: Request, user: User, db: UserDb) -> CreditMatch:
    return _match(request, db, user, programme_id)


@router.put("/programmes/{programme_id}/credit-rules")
def save_credit_rules(
    programme_id: UUID, data: CreditRules, request: Request, user: User, db: UserDb
) -> CreditMatch:
    credits.save_rules(db, user.id, programme_id, data, _active(db, user))
    return _match(request, db, user, programme_id)
