"""Checks across fields, with messages fit to show. Single fields are checked by the schemas."""

import re
from datetime import date

from .. import clock
from ..errors import api_error
from ..schemas_profile import EducationIn, PersonalIn, TestIn

# Scores a test can actually give: (lowest, highest). Other tests are free text.
SCORE_RANGES = {
    "ielts": (0, 9),
    "toefl": (0, 120),
    "gre": (260, 340),
    "gmat": (200, 805),
    "duolingo": (10, 160),
    "pte": (10, 90),
}
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _bad(message: str):
    return api_error(422, "invalid_value", message)


def personal(data: PersonalIn) -> None:
    today = clock.today()
    if data.date_of_birth and not date(1900, 1, 1) <= data.date_of_birth < today:
        raise _bad("Date of birth must be a date in the past.")
    if data.contact_email and not _EMAIL.match(data.contact_email):
        raise _bad("That email address is not complete.")
    if data.passport_issue_date and data.passport_issue_date > today:
        raise _bad("The passport issue date is in the future.")
    if (
        data.passport_issue_date
        and data.passport_expiry_date
        and data.passport_expiry_date <= data.passport_issue_date
    ):
        raise _bad("The passport expiry date must be after its issue date.")


def education(data: EducationIn) -> None:
    if data.start_year and data.end_year and data.end_year < data.start_year:
        raise _bad("The end year is before the start year.")


def test(data: TestIn) -> None:
    if data.test_date and data.expiry_date and data.expiry_date <= data.test_date:
        raise _bad("The expiry date must be after the test date.")
    score = (data.score or "").strip()
    if not score:
        return
    if data.test_date and data.test_date > clock.today():
        raise _bad("A test in the future cannot have a score yet.")
    words = data.name.lower().split()
    bounds = SCORE_RANGES.get(words[0]) if words else None
    if not bounds:
        return
    try:
        value = float(score)
    except ValueError:
        value = None
    if value is None or not bounds[0] <= value <= bounds[1]:
        raise _bad(f"{data.name} scores run from {bounds[0]} to {bounds[1]}.")
