"""The facts about a user that rules and automation read: the profile, boiled down."""

import logging

from fastapi import Request

from ..db import Conn
from ..schemas import Preferences
from . import account, automation, credits, eligibility, profile, syllabus
from .eligibility import Facts

log = logging.getLogger(__name__)


# Writes here cannot settle anything in an application.
_UNRELATED = ("/api/settings", "/api/bin/", "/api/finance/rates", "/api/finance/budgets", "/api/admin")


def build(request: Request, conn: Conn, user_id, email: str) -> tuple[Facts, Preferences]:
    return build_for(request.app.state.cipher, conn, user_id, email)


def build_for(cipher, conn: Conn, user_id, email: str) -> tuple[Facts, Preferences]:
    preferences = account.get_me(conn, user_id, email).preferences
    full = profile.read_profile(conn, user_id, cipher, preferences)
    facts = eligibility.facts_from_profile(full, preferences)
    facts.areas = credits.with_confirmed(conn, user_id, syllabus.area_facts(conn, user_id))
    return facts, preferences


def sync_after_write(request: Request, conn: Conn, user_id, email: str) -> None:
    """After any change, bring every application in step. A failure here never loses the change."""
    if not request.url.path.startswith(_UNRELATED):
        sync(request.app.state.cipher, request.app.state.fx, conn, user_id, email)


def sync(cipher, fx, conn: Conn, user_id, email: str) -> None:
    if not conn.execute(
        "select 1 from app.application where user_id = %s union all "
        "select 1 from app.visa_item where user_id = %s limit 1", [user_id, user_id],
    ).fetchone():
        return
    try:
        with conn.transaction():
            facts, _ = build_for(cipher, conn, user_id, email)
            automation.sync_all(conn, user_id, facts, fx)
    except Exception:  # noqa: BLE001 - the savepoint is rolled back; the owner's change stays
        log.exception("automatic update failed")
