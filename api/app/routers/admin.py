"""For the administrator: accounts, system health and failed jobs. Never anyone's records."""

from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Request
from pydantic import BaseModel

from ..db import Conn
from ..deps import User, UserDb
from ..errors import api_error
from ..schemas import AccountDeletion, Strict
from ..services import account

router = APIRouter(prefix="/admin", tags=["admin"])


class AdminAccount(BaseModel):
    user_id: UUID
    email: str
    created_at: datetime
    last_sign_in_at: datetime | None
    role: str
    storage_bytes: int
    # Switched on by an administrator. Administrators can always use the AI.
    ai_enabled: bool = False


class JobFailure(BaseModel):
    kind: str
    error: str | None
    attempts: int
    updated_at: datetime
    email: str


class AdminOverview(BaseModel):
    storage_quota_mb: int
    accounts: list[AdminAccount]
    failures: list[JobFailure]


def _require_admin(db: Conn) -> None:
    if not db.execute("select app.is_admin() as yes").fetchone()["yes"]:
        raise api_error(404, "not_found", "There is nothing here.")


def _overview(request: Request, db: Conn) -> AdminOverview:
    ai = {r["admin_ai_accounts"] for r in db.execute("select * from app.admin_ai_accounts()").fetchall()}
    return AdminOverview(
        storage_quota_mb=request.app.state.settings.storage_quota_mb,
        accounts=[AdminAccount(**r, ai_enabled=r["user_id"] in ai) for r in db.execute("select * from app.admin_accounts()").fetchall()],
        failures=[JobFailure(**r) for r in db.execute("select * from app.admin_job_failures()").fetchall()],
    )


@router.get("")
def admin_overview(request: Request, user: User, db: UserDb) -> AdminOverview:
    _require_admin(db)
    return _overview(request, db)


class AiSwitch(Strict):
    enabled: bool


@router.patch("/accounts/{user_id}/ai")
def admin_set_ai(user_id: UUID, data: AiSwitch, request: Request, user: User, db: UserDb) -> AdminOverview:
    _require_admin(db)
    if not db.execute("select app.admin_set_ai(%s, %s) as done", [user_id, data.enabled]).fetchone()["done"]:
        raise api_error(404, "account_not_found", "That account no longer exists.")
    return _overview(request, db)


@router.delete("/accounts/{user_id}")
def admin_delete_account(
    user_id: UUID, data: AccountDeletion, request: Request, user: User, db: UserDb
) -> AdminOverview:
    _require_admin(db)
    if user_id == user.id:
        raise api_error(409, "own_account", "Delete your own account from Settings.")
    found = db.execute("select email from app.admin_accounts() where user_id = %s", [user_id]).fetchone()
    if not found:
        raise api_error(404, "account_not_found", "That account no longer exists.")
    if data.confirm_email.strip().lower() != found["email"].lower():
        raise api_error(400, "confirmation_mismatch", "Type the account's email address to confirm.")
    account.delete_account(request.app.state.settings, request.app.state.storage, user_id)
    return _overview(request, db)
