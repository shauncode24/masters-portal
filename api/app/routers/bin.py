"""The bin: deleted programmes, files and expenses, kept for 30 days."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Request
from pydantic import BaseModel

from ..deps import User, UserDb
from ..services import bin as bin_

router = APIRouter(prefix="/bin", tags=["bin"])


class BinItem(BaseModel):
    id: UUID
    kind: Literal["programme", "document", "expense"]
    label: str
    created_at: datetime
    expires_at: datetime


def _items(db, user_id: UUID) -> list[BinItem]:
    return [BinItem(**row) for row in bin_.list_items(db, user_id)]


@router.get("")
def list_bin(request: Request, user: User, db: UserDb) -> list[BinItem]:
    bin_.purge_expired(db, request.app.state.storage, user.id)
    return _items(db, user.id)


@router.post("/{item_id}/restore")
def restore_from_bin(item_id: UUID, user: User, db: UserDb) -> list[BinItem]:
    bin_.restore(db, user.id, item_id)
    return _items(db, user.id)


@router.delete("/{item_id}")
def delete_from_bin(item_id: UUID, request: Request, user: User, db: UserDb) -> list[BinItem]:
    bin_.purge(db, request.app.state.storage, user.id, item_id)
    return _items(db, user.id)
