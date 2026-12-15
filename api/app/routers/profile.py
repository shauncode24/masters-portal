from fastapi import APIRouter

from ..config import PRIVACY_POLICY_VERSION
from ..deps import User, UserDb
from ..errors import api_error
from ..schemas import ConsentIn, Me, MeUpdate
from ..services import account

router = APIRouter(tags=["profile"])


@router.get("/me")
def read_me(user: User, db: UserDb) -> Me:
    return account.get_me(db, user.id, user.email)


@router.patch("/me")
def change_me(change: MeUpdate, user: User, db: UserDb) -> Me:
    account.update_me(db, user.id, change)
    return account.get_me(db, user.id, user.email)


@router.post("/me/consent")
def accept_policy(consent: ConsentIn, user: User, db: UserDb) -> Me:
    if consent.version != PRIVACY_POLICY_VERSION:
        raise api_error(409, "stale_policy", "The policy has changed. Reload and read it again.")
    account.record_consent(db, user.id, consent.version)
    return account.get_me(db, user.id, user.email)
