import base64
import hashlib
import hmac
import re
import struct
import time
from pathlib import Path

import httpx
from fastapi.testclient import TestClient

import pytest
from app.config import AI_CONSENT_VERSION, PRIVACY_POLICY_VERSION
from app.main import create_app


def test_health_needs_no_token(client):
    assert client.get("/api/health").json() == {"status": "ok", "database": True}


def test_data_routes_need_a_token(app, client):
    public = {"/api/health"}
    checked = 0
    for path, operations in app.openapi()["paths"].items():
        if path in public:
            continue
        url = re.sub(r"\{[^}]+\}", "00000000-0000-4000-8000-000000000000", path)
        for method in operations:
            for headers in ({}, {"Authorization": "Bearer nonsense"}):
                assert client.request(method, url, headers=headers).status_code == 401, path
            checked += 1
    assert checked >= 8


def test_new_account_must_accept_the_policy(client, alice):
    me = client.get("/api/me", headers=alice.headers).json()
    assert me["email"] == alice.email
    assert me["role"] == "user"
    assert me["consent_required"] is True

    stale = client.post("/api/me/consent", headers=alice.headers, json={"version": "old"})
    assert stale.status_code == 409

    accepted = client.post(
        "/api/me/consent", headers=alice.headers, json={"version": PRIVACY_POLICY_VERSION}
    )
    assert accepted.json()["consent_required"] is False


def test_consent_given_at_sign_up_is_recorded(client, auth):
    account = auth.create(privacy_policy_version=PRIVACY_POLICY_VERSION)
    assert client.get("/api/me", headers=account.headers).json()["consent_required"] is False


@pytest.mark.parametrize("ticked", [True, False])
def test_ai_consent_is_recorded_only_when_ticked_at_sign_up(client, auth, ticked):
    metadata = {"privacy_policy_version": PRIVACY_POLICY_VERSION}
    if ticked:
        metadata["ai_consent_version"] = AI_CONSENT_VERSION
    account = auth.create(**metadata)
    status = client.get("/api/copilot/status", headers=account.headers).json()
    assert status["consented"] is ticked


def test_policy_version_matches_the_web_app():
    config = Path(__file__).parents[2] / "web" / "src" / "lib" / "config.ts"
    found = re.search(r"PRIVACY_POLICY_VERSION = '([^']+)'", config.read_text(encoding="utf-8"))
    assert found and found.group(1) == PRIVACY_POLICY_VERSION
    ai = re.search(r"AI_CONSENT_VERSION = '([^']+)'", config.read_text(encoding="utf-8"))
    assert ai and ai.group(1) == AI_CONSENT_VERSION


def test_preferences_are_saved_per_country(client, alice):
    def patch(body):
        response = client.patch("/api/me", headers=alice.headers, json=body)
        assert response.status_code == 200, response.text
        return response.json()

    patch({"display_name": "  Sam  ", "country": "de"})
    patch({"intake": {"de": {"term": "winter", "year": 2027}}})
    me = patch({"intake": {"us": {"term": "fall", "year": 2027}}})

    assert me["display_name"] == "Sam"
    assert me["preferences"]["country"] == "de"
    assert me["preferences"]["intake"] == {
        "de": {"term": "winter", "year": 2027},
        "us": {"term": "fall", "year": 2027},
    }
    assert patch({"intake": {"de": None}})["preferences"]["intake"].keys() == {"us"}


def test_invalid_preferences_are_rejected(client, alice):
    for body in (
        {"country": "uk"},
        {"intake": {"de": {"term": "winter", "year": 1999}}},
        {"role": "admin"},
    ):
        assert client.patch("/api/me", headers=alice.headers, json=body).status_code == 422


def test_cors_allows_only_the_app(client, settings):
    def preflight(origin):
        return client.options(
            "/api/me",
            headers={"Origin": origin, "Access-Control-Request-Method": "GET"},
        ).headers.get("access-control-allow-origin")

    assert preflight(settings.origins[0]) == settings.origins[0]
    assert preflight("https://elsewhere.example") is None


def test_rate_limit_is_per_user(settings, alice, bob):
    limited = create_app(settings.model_copy(update={"rate_limit_per_minute": 3}))
    with TestClient(limited) as client:
        # Start early in a window so the requests cannot straddle two of them.
        if time.time() % 60 > 50:
            time.sleep(60 - time.time() % 60)
        statuses = [client.get("/api/me", headers=alice.headers).status_code for _ in range(5)]
        assert statuses == [200, 200, 200, 429, 429]
        assert client.get("/api/me", headers=bob.headers).status_code == 200


def test_signed_out_token_stops_working(client, settings, auth, alice):
    assert client.get("/api/me", headers=alice.headers).status_code == 200
    httpx.post(f"{settings.auth_url}/logout", headers=auth.as_user(alice)).raise_for_status()
    assert client.get("/api/me", headers=alice.headers).status_code == 401


def totp_code(secret: str) -> str:
    key = base64.b32decode(secret + "=" * (-len(secret) % 8))
    digest = hmac.new(key, struct.pack(">Q", int(time.time()) // 30), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    number = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return f"{number % 1_000_000:06d}"


def test_second_factor_is_enforced_once_enabled(client, settings, auth, alice):
    base, headers = settings.auth_url, auth.as_user(alice)
    factor = httpx.post(f"{base}/factors", headers=headers, json={"factor_type": "totp"}).json()
    challenge = httpx.post(f"{base}/factors/{factor['id']}/challenge", headers=headers).json()
    verified = httpx.post(
        f"{base}/factors/{factor['id']}/verify",
        headers=headers,
        json={"challenge_id": challenge["id"], "code": totp_code(factor["totp"]["secret"])},
    )
    verified.raise_for_status()
    upgraded = {"Authorization": f"Bearer {verified.json()['access_token']}"}

    # A fresh password-only sign-in is no longer enough.
    password_only = auth.sign_in(alice.email)
    refused = client.get("/api/me", headers=password_only.headers)
    assert refused.status_code == 403
    assert refused.json()["detail"]["code"] == "mfa_required"

    assert client.get("/api/me", headers=upgraded).status_code == 200


def test_account_deletion_removes_everything(client, admin_db, alice, bob):
    client.post("/api/settings/export", headers=alice.headers)

    wrong = client.request(
        "DELETE", "/api/settings/account", headers=alice.headers, json={"confirm_email": bob.email}
    )
    assert wrong.status_code == 400

    done = client.request(
        "DELETE",
        "/api/settings/account",
        headers=alice.headers,
        json={"confirm_email": alice.email.upper()},
    )
    assert done.status_code == 204, done.text

    for table in ("user_profile", "role", "consent", "usage_counter", "job", "activity_log"):
        query = f"select count(*) as n from app.{table} where user_id = %s"
        assert admin_db.execute(query, [alice.id]).fetchone()["n"] == 0, table
    assert client.get("/api/me", headers=alice.headers).status_code == 401
    assert client.get("/api/me", headers=bob.headers).status_code == 200
