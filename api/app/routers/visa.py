"""Visa and relocation checklist, and search across everything entered."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Request

from ..deps import User, UserDb
from ..schemas_planner import SearchGroup, VisaItemIn, VisaList
from ..services import account, search, visa
from .universities import facts_for

router = APIRouter(tags=["visa"])


@router.get("/visa")
def read_visa(request: Request, user: User, db: UserDb) -> VisaList:
    return visa.list_items(db, user.id, facts_for(request, db, user))


@router.post("/visa", status_code=201)
def add_visa_item(data: VisaItemIn, request: Request, user: User, db: UserDb) -> VisaList:
    visa.add_item(db, user.id, account.active_country(db, user.id), data)
    return visa.list_items(db, user.id, facts_for(request, db, user))


@router.patch("/visa/{item_id}")
def edit_visa_item(item_id: UUID, data: VisaItemIn, request: Request, user: User, db: UserDb) -> VisaList:
    visa.update_item(db, user.id, item_id, data, account.active_country(db, user.id))
    return visa.list_items(db, user.id, facts_for(request, db, user))


@router.delete("/visa/{item_id}")
def remove_visa_item(item_id: UUID, request: Request, user: User, db: UserDb) -> VisaList:
    visa.delete_item(db, user.id, item_id, account.active_country(db, user.id))
    return visa.list_items(db, user.id, facts_for(request, db, user))


@router.get("/search")
def find(q: Annotated[str, Query(max_length=100)], user: User, db: UserDb) -> list[SearchGroup]:
    return search.search(db, user.id, q, account.active_country(db, user.id))
