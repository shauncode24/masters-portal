from uuid import UUID

import httpx
from psycopg.types.json import Jsonb

from ..config import PRIVACY_POLICY_VERSION, Settings
from ..db import Conn
from ..schemas import Me, MeUpdate, Preferences
from .activity import log
from .storage import Storage


def get_me(conn: Conn, user_id: UUID, email: str) -> Me:
    row = conn.execute(
        """
        select p.display_name, p.preferences, r.role,
               exists (
                 select 1 from app.consent c
                 where c.user_id = p.user_id and c.kind = 'privacy_policy'
                   and c.version = %(version)s and c.withdrawn_at is null
               ) as consented
        from app.user_profile p join app.role r using (user_id)
        where p.user_id = %(user_id)s
        """,
        {"user_id": user_id, "version": PRIVACY_POLICY_VERSION},
    ).fetchone()
    return Me(
        user_id=user_id,
        email=email,
        display_name=row["display_name"],
        role=row["role"],
        preferences=Preferences.model_validate(row["preferences"]),
        consent_required=not row["consented"],
    )


def active_country(conn: Conn, user_id: UUID) -> str:
    """The country the toggle is on. Everything country-specific follows it."""
    row = conn.execute(
        "select preferences->>'country' as country from app.user_profile where user_id = %s", [user_id]
    ).fetchone()
    return (row and row["country"]) or "us"


def update_me(conn: Conn, user_id: UUID, change: MeUpdate) -> None:
    row = conn.execute(
        "select display_name, preferences from app.user_profile where user_id = %s for update",
        [user_id],
    ).fetchone()
    preferences = Preferences.model_validate(row["preferences"])
    display_name = row["display_name"]

    if "display_name" in change.model_fields_set:
        display_name = (change.display_name or "").strip() or None
    if change.country is not None:
        preferences.country = change.country
    for country, intake in (change.intake or {}).items():
        if intake is None:
            preferences.intake.pop(country, None)
        else:
            preferences.intake[country] = intake
    # These can be cleared, so what counts is whether they were sent.
    sent = change.model_fields_set
    if "countries" in sent:
        preferences.countries = list(dict.fromkeys(change.countries or []))
    if "study_field" in sent:
        preferences.study_field = (change.study_field or "").strip() or None
    if "budget_amount" in sent:
        preferences.budget_amount = change.budget_amount
    if change.budget_currency is not None:
        preferences.budget_currency = change.budget_currency
    if "onboarding_step" in sent:
        preferences.onboarding_step = change.onboarding_step
    if change.email_reminders is not None:
        preferences.email_reminders = change.email_reminders
    if "display_currency" in sent:
        preferences.display_currency = change.display_currency
    if "timezone" in sent:
        preferences.timezone = change.timezone
    if change.cgpa_method is not None:
        preferences.cgpa_method = change.cgpa_method

    # Keep any stored keys this version of the model does not know about.
    stored = {**row["preferences"], **preferences.model_dump(mode="json")}
    conn.execute(
        "update app.user_profile set display_name = %s, preferences = %s where user_id = %s",
        [display_name, Jsonb(stored), user_id],
    )


def record_consent(conn: Conn, user_id: UUID, version: str) -> None:
    conn.execute(
        """
        insert into app.consent (user_id, kind, version) values (%s, 'privacy_policy', %s)
        on conflict (user_id, kind, version) do update
          set withdrawn_at = null, granted_at = now()
        """,
        [user_id, version],
    )
    log(conn, user_id, "consent.granted", {"kind": "privacy_policy", "version": version})


def delete_account(settings: Settings, storage: Storage, user_id: UUID) -> None:
    """Remove the user's files, then the auth user. Every app table cascades from it."""
    # Files go first: storage does not cascade, and if this fails the account stays
    # so the user can try again. Listing the folder also catches any orphans.
    storage.remove(list(storage.paths(str(user_id))))
    key = settings.supabase_secret_key.get_secret_value()
    response = httpx.delete(
        f"{settings.server_url}/auth/v1/admin/users/{user_id}",
        headers={"apikey": key, "Authorization": f"Bearer {key}"},
        timeout=20,
    )
    if response.status_code != 404:
        response.raise_for_status()
