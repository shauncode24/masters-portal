"""What belongs to which country. One table, read by every screen and endpoint.

The US / Germany toggle is strict: with one country on, nothing that belongs only to the other
is shown or accepted. Records of the hidden country are kept, never deleted.
"""

import re

from .errors import api_error

COUNTRIES = ("us", "de")
NAMES = {"us": "United States", "de": "Germany"}
OTHER = {"us": "de", "de": "us"}

# Tests only one country uses, by test family.
TEST_COUNTRY = {"dmat": "de"}
# Profile sections and upload slots only one country uses.
SECTION_COUNTRY = {"aps": "de"}
SLOT_COUNTRY = {"aps": "de"}

# The month a term starts in, used wherever an intake needs a date.
INTAKE_MONTH = {"spring": 1, "summer": 5, "fall": 8, "winter": 10}

# How many months before the intake or a visa appointment a passport must still be valid.
PASSPORT_WARNING_MONTHS = 6
# Days after asking for a letter before a follow-up is suggested.
FOLLOW_UP_DAYS = 7

_FAMILIES = ("ielts", "toefl", "gre", "gmat", "pte", "duolingo", "dmat", "testdaf", "telc")


def test_family(name: str | None) -> str:
    """"IELTS Academic" and "ielts" are one test; anything unknown is its own family."""
    plain = re.sub(r"[^a-z0-9]", "", (name or "").lower())
    for family in _FAMILIES:
        if plain.startswith(family):
            return family
    return plain


def test_visible(name: str | None, country: str) -> bool:
    owner = TEST_COUNTRY.get(test_family(name))
    return owner is None or owner == country


def slot_visible(slot: str, country: str) -> bool:
    owner = SLOT_COUNTRY.get(slot)
    return owner is None or owner == country


def section_visible(key: str, country: str) -> bool:
    owner = SECTION_COUNTRY.get(key)
    return owner is None or owner == country


def require(country: str | None, active: str, what: str = "do this") -> None:
    """Refuse something that belongs to the country that is switched off."""
    if country and country != active:
        raise wrong_country(country, what)


def wrong_country(country: str, what: str = "see this"):
    return api_error(
        409, "wrong_country", f"This belongs to {NAMES[country]}. Switch to {NAMES[country]} to {what}.",
        country=country,
    )
