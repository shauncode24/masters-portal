"""Programmes, their requirements, applications and offers."""

from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Request

from ..db import Conn
from ..deps import CurrentUser, User, UserDb
from ..schemas import Preferences
from ..schemas_planner import (
    ApplicationIn, ChecklistIn, Country, DocumentItemIn, FitItemIn, FundingIn, OfferIn,
    ProgrammeDetail, ProgrammeIn, ProgrammeList, RecommenderIn, RequirementIn, TimelineIn,
    TimelineOut,
)
from ..services import account, eligibility, profile, syllabus, tasks, universities
from ..services.activity import log

router = APIRouter(tags=["universities"])


def context_for(request: Request, db: Conn, user: CurrentUser) -> tuple[eligibility.Facts, Preferences]:
    preferences = account.get_me(db, user.id, user.email).preferences
    facts = eligibility.facts_from_profile(
        profile.read_profile(db, user.id, request.app.state.cipher, preferences)
    )
    facts.areas = syllabus.area_facts(db, user.id)
    return facts, preferences


def facts_for(request: Request, db: Conn, user: CurrentUser) -> eligibility.Facts:
    return context_for(request, db, user)[0]


def detail(request: Request, db: Conn, user: CurrentUser, programme_id: UUID) -> ProgrammeDetail:
    facts, preferences = context_for(request, db, user)
    return universities.get_detail(db, user.id, programme_id, facts, date.today(), preferences)


@router.get("/programmes")
def list_programmes(
    request: Request, user: User, db: UserDb, country: Country | None = None
) -> ProgrammeList:
    rows, pending = universities.list_programmes(
        db, user.id, facts_for(request, db, user), date.today(), country
    )
    return ProgrammeList(programmes=rows, pending=pending)


@router.post("/programmes", status_code=201)
def add_programme(data: ProgrammeIn, request: Request, user: User, db: UserDb) -> ProgrammeDetail:
    programme_id = universities.create_programme(db, user.id, data)
    log(db, user.id, "programme.created", {"programme": str(programme_id)})
    return detail(request, db, user, programme_id)


# Before the id route, so "compare" is not read as an id.
@router.get("/programmes/compare")
def compare(
    request: Request, user: User, db: UserDb, ids: Annotated[list[UUID], Query(max_length=4)]
) -> list[ProgrammeDetail]:
    (facts, preferences), today = context_for(request, db, user), date.today()
    return [universities.get_detail(db, user.id, i, facts, today, preferences) for i in ids]


@router.get("/programmes/{programme_id}")
def read_programme(programme_id: UUID, request: Request, user: User, db: UserDb) -> ProgrammeDetail:
    return detail(request, db, user, programme_id)


@router.patch("/programmes/{programme_id}")
def edit_programme(
    programme_id: UUID, data: ProgrammeIn, request: Request, user: User, db: UserDb
) -> ProgrammeDetail:
    universities.update_programme(db, user.id, programme_id, data)
    return detail(request, db, user, programme_id)


@router.delete("/programmes/{programme_id}", status_code=204)
def remove_programme(programme_id: UUID, user: User, db: UserDb) -> None:
    universities.delete_programme(db, user.id, programme_id)
    log(db, user.id, "programme.deleted", {"programme": str(programme_id)})


@router.post("/programmes/{programme_id}/accept")
def accept_programme(programme_id: UUID, request: Request, user: User, db: UserDb) -> ProgrammeDetail:
    universities.accept_programme(db, user.id, programme_id)
    return detail(request, db, user, programme_id)


@router.post("/programmes/{programme_id}/requirements", status_code=201)
def add_requirement(
    programme_id: UUID, data: RequirementIn, request: Request, user: User, db: UserDb
) -> ProgrammeDetail:
    universities.add_requirement(db, user.id, programme_id, data)
    return detail(request, db, user, programme_id)


@router.patch("/requirements/{requirement_id}")
def edit_requirement(
    requirement_id: UUID, data: RequirementIn, request: Request, user: User, db: UserDb
) -> ProgrammeDetail:
    programme_id = universities.update_requirement(db, user.id, requirement_id, data)
    return detail(request, db, user, programme_id)


@router.delete("/requirements/{requirement_id}")
def remove_requirement(
    requirement_id: UUID, request: Request, user: User, db: UserDb
) -> ProgrammeDetail:
    programme_id = universities.delete_requirement(db, user.id, requirement_id)
    return detail(request, db, user, programme_id)


@router.patch("/applications/{application_id}")
def edit_application(
    application_id: UUID, data: ApplicationIn, request: Request, user: User, db: UserDb
) -> ProgrammeDetail:
    programme_id = universities.update_application(db, user.id, application_id, data)
    if data.status:
        log(db, user.id, "application.status", {"application": str(application_id), "to": data.status})
    return detail(request, db, user, programme_id)


@router.post("/applications/{application_id}/offers", status_code=201)
def add_offer(
    application_id: UUID, data: OfferIn, request: Request, user: User, db: UserDb
) -> ProgrammeDetail:
    return detail(request, db, user, universities.add_offer(db, user.id, application_id, data))


@router.patch("/offers/{offer_id}")
def edit_offer(offer_id: UUID, data: OfferIn, request: Request, user: User, db: UserDb) -> ProgrammeDetail:
    return detail(request, db, user, universities.update_offer(db, user.id, offer_id, data))


@router.delete("/offers/{offer_id}")
def remove_offer(offer_id: UUID, request: Request, user: User, db: UserDb) -> ProgrammeDetail:
    return detail(request, db, user, universities.delete_offer(db, user.id, offer_id))


@router.post("/applications/{application_id}/timeline", status_code=201)
def timeline(
    application_id: UUID, data: TimelineIn, request: Request, user: User, db: UserDb
) -> TimelineOut:
    created, skipped, _ = universities.make_timeline(db, user.id, application_id, date.today(), data.full)
    return TimelineOut(
        created=created, skipped=skipped, tasks=tasks.list_tasks(db, user.id, application_id=application_id)
    )


# Checklist, recommenders, funding and fit ----------------------------------------------


@router.post("/applications/{application_id}/checklist", status_code=201)
def standard_checklist(
    application_id: UUID, data: ChecklistIn, request: Request, user: User, db: UserDb
) -> ProgrammeDetail:
    return detail(request, db, user, universities.add_standard_documents(db, user.id, application_id))


@router.post("/applications/{application_id}/documents", status_code=201)
def add_document(
    application_id: UUID, data: DocumentItemIn, request: Request, user: User, db: UserDb
) -> ProgrammeDetail:
    return detail(request, db, user, universities.add_child(db, user.id, "document", application_id, data))


@router.patch("/checklist/{item_id}")
def edit_document(item_id: UUID, data: DocumentItemIn, request: Request, user: User, db: UserDb) -> ProgrammeDetail:
    return detail(request, db, user, universities.update_child(db, user.id, "document", item_id, data))


@router.delete("/checklist/{item_id}")
def remove_document(item_id: UUID, request: Request, user: User, db: UserDb) -> ProgrammeDetail:
    return detail(request, db, user, universities.delete_child(db, user.id, "document", item_id))


@router.post("/applications/{application_id}/recommenders", status_code=201)
def add_recommender(
    application_id: UUID, data: RecommenderIn, request: Request, user: User, db: UserDb
) -> ProgrammeDetail:
    return detail(request, db, user, universities.add_child(db, user.id, "recommender", application_id, data))


@router.patch("/recommenders/{item_id}")
def edit_recommender(item_id: UUID, data: RecommenderIn, request: Request, user: User, db: UserDb) -> ProgrammeDetail:
    return detail(request, db, user, universities.update_child(db, user.id, "recommender", item_id, data))


@router.delete("/recommenders/{item_id}")
def remove_recommender(item_id: UUID, request: Request, user: User, db: UserDb) -> ProgrammeDetail:
    return detail(request, db, user, universities.delete_child(db, user.id, "recommender", item_id))


@router.post("/programmes/{programme_id}/funding", status_code=201)
def add_funding(
    programme_id: UUID, data: FundingIn, request: Request, user: User, db: UserDb
) -> ProgrammeDetail:
    return detail(request, db, user, universities.add_child(db, user.id, "funding", programme_id, data))


@router.patch("/funding/{item_id}")
def edit_funding(item_id: UUID, data: FundingIn, request: Request, user: User, db: UserDb) -> ProgrammeDetail:
    return detail(request, db, user, universities.update_child(db, user.id, "funding", item_id, data))


@router.delete("/funding/{item_id}")
def remove_funding(item_id: UUID, request: Request, user: User, db: UserDb) -> ProgrammeDetail:
    return detail(request, db, user, universities.delete_child(db, user.id, "funding", item_id))


@router.post("/programmes/{programme_id}/fit", status_code=201)
def add_fit_item(
    programme_id: UUID, data: FitItemIn, request: Request, user: User, db: UserDb
) -> ProgrammeDetail:
    return detail(request, db, user, universities.add_child(db, user.id, "fit", programme_id, data))


@router.patch("/fit/{item_id}")
def edit_fit_item(item_id: UUID, data: FitItemIn, request: Request, user: User, db: UserDb) -> ProgrammeDetail:
    return detail(request, db, user, universities.update_child(db, user.id, "fit", item_id, data))


@router.delete("/fit/{item_id}")
def remove_fit_item(item_id: UUID, request: Request, user: User, db: UserDb) -> ProgrammeDetail:
    return detail(request, db, user, universities.delete_child(db, user.id, "fit", item_id))
