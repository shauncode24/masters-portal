"""The backend may reach Supabase at another address than the browser does."""

import httpx

from app.auth import TokenVerifier
from app.config import Settings
from app.services.storage import Storage

PUBLIC = "http://127.0.0.1:54321"
INTERNAL = "http://host.docker.internal:54321"


def make(**extra) -> Settings:
    return Settings(
        _env_file=None,
        database_url="postgresql://unused",
        supabase_url=PUBLIC,
        supabase_secret_key="test-key",
        allowed_origins="http://app.test",
        field_encryption_key="unused",
        **extra,
    )


def test_the_public_address_is_used_for_everything_by_default(monkeypatch):
    monkeypatch.delenv("SUPABASE_INTERNAL_URL", raising=False)
    assert make().server_url == PUBLIC


def test_links_keep_the_public_address_while_requests_use_the_internal_one():
    storage = Storage(make(supabase_internal_url=INTERNAL))
    seen = []

    def answer(request: httpx.Request) -> httpx.Response:
        seen.append(str(request.url))
        return httpx.Response(200, json={"signedURL": "/object/sign/documents/a?token=t"})

    storage.http = httpx.Client(base_url=storage.base, transport=httpx.MockTransport(answer))
    link = storage.signed_link("a", "a.pdf")

    assert seen == [f"{INTERNAL}/storage/v1/object/sign/documents/a"]
    assert link.startswith(f"{PUBLIC}/storage/v1/object/sign/documents/a?token=t")


def test_tokens_keep_the_public_issuer_while_keys_come_from_the_internal_address():
    settings = make(supabase_internal_url=INTERNAL)
    verifier = TokenVerifier.for_supabase(settings.auth_url, settings.server_url)

    assert verifier._issuer == f"{PUBLIC}/auth/v1"
    assert verifier._keys.uri == f"{INTERNAL}/auth/v1/.well-known/jwks.json"
