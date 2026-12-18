"""The profile sections. Every change returns the whole profile, recalculated."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Path, Request

from ..db import Conn
from ..deps import CurrentUser, User, UserDb
from ..errors import api_error
from ..schemas_profile import (
    ApsIn,
    ConfirmIn,
    EducationIn,
    ExperienceIn,
    GradingScaleIn,
    Level,
    PersonalIn,
    Profile,
    SemesterIn,
    TestIn,
)
from .. import countries
from ..services import account, profile, provenance, syllabus, validate
from ..services.activity import log

router = APIRouter(prefix="/profile", tags=["profile"])

SemesterNumber = Annotated[int, Path(ge=1, le=16)]
_missing = api_error(404, "record_not_found", "That entry no longer exists.")


def _test_in_scope(db: Conn, user: CurrentUser, name: str) -> None:
    """A test that belongs to the other country cannot be added or edited while it is off."""
    active = account.active_country(db, user.id)
    if not countries.test_visible(name, active):
        raise countries.wrong_country(countries.OTHER[active], "add this test")


def current_profile(request: Request, db: Conn, user: CurrentUser) -> Profile:
    preferences = account.get_me(db, user.id, user.email).preferences
    return profile.read_profile(db, user.id, request.app.state.cipher, preferences)


@router.get("")
def read_profile(request: Request, user: User, db: UserDb) -> Profile:
    return current_profile(request, db, user)


@router.put("/personal")
def save_personal(data: PersonalIn, request: Request, user: User, db: UserDb) -> Profile:
    validate.personal(data)
    profile.save_personal(db, user.id, data, request.app.state.cipher)
    return current_profile(request, db, user)


@router.put("/education/{level}")
def save_education(
    level: Level, data: EducationIn, request: Request, user: User, db: UserDb
) -> Profile:
    validate.education(data)
    profile.save_education(db, user.id, level, data)
    return current_profile(request, db, user)


@router.put("/semesters/{number}")
def save_semester(
    number: SemesterNumber, data: SemesterIn, request: Request, user: User, db: UserDb
) -> Profile:
    profile.save_semester(db, user.id, number, data)
    syllabus.rematch(db, user.id)
    return current_profile(request, db, user)


@router.delete("/semesters/{number}")
def delete_semester(number: SemesterNumber, request: Request, user: User, db: UserDb) -> Profile:
    if not profile.delete_semester(db, user.id, number):
        raise _missing
    return current_profile(request, db, user)


@router.put("/grading-scale")
def save_grading_scale(data: GradingScaleIn, request: Request, user: User, db: UserDb) -> Profile:
    profile.save_grading_scale(db, user.id, data)
    return current_profile(request, db, user)


@router.post("/tests", status_code=201)
def add_test(data: TestIn, request: Request, user: User, db: UserDb) -> Profile:
    _test_in_scope(db, user, data.name)
    validate.test(data)
    profile.save_test(db, user.id, data, None)
    return current_profile(request, db, user)


@router.put("/tests/{test_id}")
def save_test(test_id: UUID, data: TestIn, request: Request, user: User, db: UserDb) -> Profile:
    row = profile.test_row(db, user.id, test_id)
    if row is None:
        raise _missing
    _test_in_scope(db, user, data.name)
    validate.test(data)
    profile.save_test(db, user.id, data, row)
    return current_profile(request, db, user)


@router.delete("/tests/{test_id}")
def delete_test(test_id: UUID, request: Request, user: User, db: UserDb) -> Profile:
    if not profile.delete_test(db, user.id, test_id):
        raise _missing
    return current_profile(request, db, user)


@router.put("/aps")
def save_aps(data: ApsIn, request: Request, user: User, db: UserDb) -> Profile:
    countries.require("de", account.active_country(db, user.id), "change the APS record")
    profile.save_aps(db, user.id, data)
    return current_profile(request, db, user)


@router.post("/experience", status_code=201)
def add_experience(data: ExperienceIn, request: Request, user: User, db: UserDb) -> Profile:
    profile.save_experience(db, user.id, data, None)
    return current_profile(request, db, user)


@router.put("/experience/{item_id}")
def save_experience(
    item_id: UUID, data: ExperienceIn, request: Request, user: User, db: UserDb
) -> Profile:
    if not profile.save_experience(db, user.id, data, item_id):
        raise _missing
    return current_profile(request, db, user)


@router.delete("/experience/{item_id}")
def delete_experience(item_id: UUID, request: Request, user: User, db: UserDb) -> Profile:
    if not profile.delete_experience(db, user.id, item_id):
        raise _missing
    return current_profile(request, db, user)


@router.post("/confirm")
def confirm_values(data: ConfirmIn, request: Request, user: User, db: UserDb) -> Profile:
    """Accept the extracted values of one record as they are."""
    count = provenance.confirm(db, user.id, data.record_type, data.record_id)
    if count:
        log(db, user.id, "extraction.confirmed",
            {"record_type": data.record_type, "record_id": str(data.record_id), "values": count})
    return current_profile(request, db, user)
