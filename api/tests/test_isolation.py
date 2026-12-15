"""Another user, and an anonymous caller, read and change nothing."""

from contextlib import contextmanager

import httpx
import psycopg
import pytest
from psycopg.types.json import Jsonb

from app.services.export import USER_TABLES


def claims(account):
    return {"sub": account.id, "role": "authenticated"}


@pytest.fixture
def rows_for_alice(admin_db, alice):
    """Make sure every user-owned table holds at least one of Alice's rows."""
    admin_db.execute(
        "insert into app.consent (user_id, kind, version) values (%s, 'privacy_policy', 'test')",
        [alice.id],
    )
    admin_db.execute(
        "insert into app.usage_counter (user_id, bucket, window_start) values (%s, 'test', now())",
        [alice.id],
    )
    admin_db.execute(
        "insert into app.job (user_id, kind, status, result) values (%s, 'export', 'failed', %s)",
        [alice.id, Jsonb({"secret": True})],
    )
    admin_db.execute(
        "insert into app.activity_log (user_id, action) values (%s, 'test.action')", [alice.id]
    )
    return alice


def app_tables(admin_db):
    return admin_db.execute(
        """
        select c.relname as name, c.relrowsecurity as rls,
               exists (
                 select 1 from pg_attribute a
                 where a.attrelid = c.oid and a.attname = 'user_id' and not a.attisdropped
               ) as user_owned
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'app' and c.relkind in ('r', 'p')
        """
    ).fetchall()


def test_every_table_has_row_level_security(admin_db):
    tables = app_tables(admin_db)
    assert tables
    assert [t["name"] for t in tables if not t["rls"]] == []


def test_every_user_owned_table_is_exported(admin_db):
    assert {t["name"] for t in app_tables(admin_db) if t["user_owned"]} == set(USER_TABLES)


@pytest.mark.parametrize("table", USER_TABLES)
def test_other_user_reads_nothing(database, rows_for_alice, bob, table):
    with database.user(claims(rows_for_alice)) as conn:
        own = conn.execute(f"select user_id::text from app.{table}").fetchall()
    with database.user(claims(bob)) as conn:
        seen = conn.execute(f"select user_id::text from app.{table}").fetchall()

    assert {row["user_id"] for row in own} == {rows_for_alice.id}
    assert rows_for_alice.id not in {row["user_id"] for row in seen}


@pytest.mark.parametrize("table", USER_TABLES)
def test_backend_login_reads_nothing_without_switching_role(database, rows_for_alice, table):
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with database.pool.connection() as conn:
            conn.execute(f"select 1 from app.{table}")


@pytest.mark.parametrize("table", USER_TABLES)
def test_supabase_anon_role_has_no_access(admin_db, table):
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with admin_db.transaction():
            admin_db.execute("set local role anon")
            admin_db.execute(f"select 1 from app.{table}")


@pytest.mark.parametrize("table", USER_TABLES)
def test_authenticated_without_identity_reads_nothing(database, rows_for_alice, table):
    with database.pool.connection() as conn, conn.transaction():
        conn.execute("set local role authenticated")
        assert conn.execute(f"select * from app.{table}").fetchall() == []


@contextmanager
def refused(database, account):
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        with database.user(claims(account)) as conn:
            yield conn


def test_cannot_write_as_another_user(database, admin_db, rows_for_alice, bob):
    for statement in (
        "insert into app.job (user_id, kind) values (%s, 'export')",
        "insert into app.activity_log (user_id, action) values (%s, 'forged')",
        "insert into app.consent (user_id, kind, version) values (%s, 'ai_processing', '1')",
    ):
        with refused(database, bob) as conn:
            conn.execute(statement, [rows_for_alice.id])

    with database.user(claims(bob)) as conn:
        changed = conn.execute(
            "update app.user_profile set display_name = 'taken' where user_id = %s",
            [rows_for_alice.id],
        )
        assert changed.rowcount == 0


@pytest.mark.parametrize(
    "statement",
    [
        "update app.role set role = 'admin'",
        "update app.usage_counter set used = 0",
        "delete from app.usage_counter",
        "update app.job set status = 'succeeded'",
        "insert into app.job (user_id, kind, status) select auth.uid(), 'export', 'succeeded'",
        "delete from app.activity_log",
        "update app.activity_log set action = 'rewritten'",
        "update app.user_profile set user_id = gen_random_uuid()",
    ],
)
def test_users_cannot_change_protected_data(database, rows_for_alice, statement):
    with refused(database, rows_for_alice) as conn:
        conn.execute(statement)


def test_worker_role_sees_only_the_queue(database, rows_for_alice):
    for table in set(USER_TABLES) - {"job"}:
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            with database.worker() as conn:
                conn.execute(f"select 1 from app.{table}")


@pytest.mark.parametrize("table", USER_TABLES)
def test_data_api_does_not_expose_the_tables(settings, auth, rows_for_alice, table):
    url = f"{settings.supabase_url}/rest/v1/{table}"
    headers = auth.as_user(rows_for_alice)

    assert httpx.get(url, headers=headers).status_code == 404
    assert httpx.get(url, headers={**headers, "Accept-Profile": "app"}).status_code == 406


def test_no_public_tables_hold_app_data(admin_db):
    public = admin_db.execute("select tablename from pg_tables where schemaname = 'public'")
    assert public.fetchall() == []
