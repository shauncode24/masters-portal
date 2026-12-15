"""Integration fixtures. Needs a running local Supabase: `npx supabase start`."""

import os
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

import httpx
import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.rows import dict_row

from app.config import Settings
from app.main import create_app
from app.services.storage import Storage
from app.worker.handlers import Services
from app.worker.runner import Worker

ADMIN_DATABASE_URL = os.environ.get(
    "TEST_ADMIN_DATABASE_URL", "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
)
PASSWORD = "synthetic-test-password"


@dataclass
class Account:
    id: str
    email: str
    token: str
    refresh_token: str

    @property
    def headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.token}"}


class Auth:
    """Just enough of Supabase Auth to create real accounts and tokens."""

    def __init__(self, settings: Settings):
        key = settings.supabase_secret_key.get_secret_value()
        self.base = settings.auth_url
        self.service_headers = {"apikey": key, "Authorization": f"Bearer {key}"}
        self.api_key = key
        self.created: list[str] = []
        self.storage = Storage(settings)
        self.http = httpx.Client(timeout=30)

    def create(self, **metadata) -> Account:
        email = f"test-{uuid4().hex}@example.test"
        response = self.http.post(
            f"{self.base}/admin/users",
            headers=self.service_headers,
            json={
                "email": email,
                "password": PASSWORD,
                "email_confirm": True,
                "user_metadata": metadata,
            },
        )
        response.raise_for_status()
        self.created.append(response.json()["id"])
        return self.sign_in(email)

    def sign_in(self, email: str) -> Account:
        response = self.http.post(
            f"{self.base}/token?grant_type=password",
            headers={"apikey": self.api_key},
            json={"email": email, "password": PASSWORD},
        )
        response.raise_for_status()
        body = response.json()
        return Account(body["user"]["id"], email, body["access_token"], body["refresh_token"])

    def as_user(self, account: Account) -> dict[str, str]:
        return {"apikey": self.api_key, **account.headers}

    def cleanup(self) -> None:
        for user_id in self.created:
            self.storage.remove(list(self.storage.paths(user_id)))
            self.http.delete(f"{self.base}/admin/users/{user_id}", headers=self.service_headers)
        self.http.close()


@pytest.fixture(scope="session")
def settings() -> Settings:
    loaded = Settings()
    if "127.0.0.1" not in loaded.supabase_url and "localhost" not in loaded.supabase_url:
        pytest.exit("Refusing to run tests against a hosted Supabase project.", returncode=2)
    # Synthetic templates: the real ones are written from the owner's documents.
    return loaded.model_copy(
        update={
            "rate_limit_per_minute": 10_000,
            "templates_dir": Path(__file__).with_name("templates"),
        }
    )


@pytest.fixture(scope="session")
def app(settings):
    return create_app(settings)


@pytest.fixture(scope="session")
def client(app) -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def database(app, client):
    return app.state.database


@pytest.fixture
def auth(settings) -> Iterator[Auth]:
    helper = Auth(settings)
    yield helper
    helper.cleanup()


@pytest.fixture
def alice(auth) -> Account:
    return auth.create()


@pytest.fixture
def bob(auth) -> Account:
    return auth.create()


@pytest.fixture
def admin_db() -> Iterator[psycopg.Connection]:
    """Superuser connection, for arranging data and checking what really happened."""
    with psycopg.connect(ADMIN_DATABASE_URL, autocommit=True, row_factory=dict_row) as conn:
        yield conn


@pytest.fixture
def worker(app, database, settings) -> Worker:
    return Worker(database, Services(settings, app.state.storage, app.state.templates))
