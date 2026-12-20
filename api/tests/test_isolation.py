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
    seed_profile(admin_db, alice.id)
    return alice


def seed_profile(admin_db, user_id):
    """One row in each profile and document table."""

    def add(statement, *values):
        return admin_db.execute(f"insert into app.{statement} returning *", values).fetchone()

    add("personal_detail (user_id, legal_name) values (%s, 'A')", user_id)
    education = add("education_record (user_id, level) values (%s, 'school10')", user_id)
    add("subject_row (user_id, education_id) values (%s, %s)", user_id, education["id"])
    semester = add("semester (user_id, number) values (%s, 1)", user_id)
    course = add("academic_course (user_id, semester_id) values (%s, %s)", user_id, semester["id"])
    add("course_fact (user_id, course_id) values (%s, %s)", user_id, course["id"])
    add("credit_setting (user_id) values (%s)", user_id)
    add("grading_scale (user_id) values (%s)", user_id)
    add("test_record (user_id, name) values (%s, 'IELTS')", user_id)
    add("aps_record (user_id) values (%s)", user_id)
    add("experience_project (user_id, kind, title) values (%s, 'project', 'P')", user_id)
    document = add(
        "document (user_id, slot, title, filename, mime_type, size_bytes, sha256, storage_path)"
        " values (%s, 'other', 't', 't.pdf', 'application/pdf', 1, 'x', %s)",
        user_id,
        f"{user_id}/seed/original.pdf",
    )
    add(
        "syllabus_section (user_id, document_id, title) values (%s, %s, 'S')",
        user_id,
        document["id"],
    )
    add(
        "extracted_field (user_id, document_id, label, value, page, status)"
        " values (%s, %s, 'l', 'v', 1, 'applied')",
        user_id,
        document["id"],
    )
    add(
        "field_provenance (user_id, record_type, record_id, field, source)"
        " values (%s, 'education', %s, 'board', 'manual')",
        user_id,
        education["id"],
    )
    seed_planner(admin_db, user_id)


def seed_planner(admin_db, user_id):
    """One row in each university, application and task table."""

    def add(statement, *values):
        return admin_db.execute(f"insert into app.{statement} returning *", values).fetchone()

    university = add("university (user_id, name, country) values (%s, 'U', 'us')", user_id)
    programme = add(
        "programme (user_id, university_id, name) values (%s, %s, 'P')", user_id, university["id"]
    )
    add("credit_rule (user_id, programme_id, rules) values (%s, %s, '{}')", user_id, programme["id"])
    chat = add("ai_conversation (user_id, title, country) values (%s, 'C', 'us')", user_id)
    message = add(
        "ai_message (user_id, conversation_id, role, content) values (%s, %s, 'user', 'm')",
        user_id,
        chat["id"],
    )
    add(
        "ai_proposal (user_id, kind, message_id, programme_id, data) values (%s, 'task', %s, %s, '{}')",
        user_id,
        message["id"],
        programme["id"],
    )
    add(
        "programme_requirement (user_id, programme_id, kind, label) values (%s, %s, 'other', 'R')",
        user_id,
        programme["id"],
    )
    application = add(
        "application (user_id, programme_id) values (%s, %s)", user_id, programme["id"]
    )
    add(
        "status_history (user_id, application_id, to_status) values (%s, %s, 'interested')",
        user_id,
        application["id"],
    )
    add(
        "offer (user_id, application_id, decision) values (%s, %s, 'admitted')",
        user_id,
        application["id"],
    )
    add(
        "application_document (user_id, application_id, kind, label) values (%s, %s, 'cv', 'CV')",
        user_id,
        application["id"],
    )
    referee = add("referee (user_id, name) values (%s, 'R')", user_id)
    add(
        "recommender (user_id, application_id, referee_id) values (%s, %s, %s)",
        user_id, application["id"], referee["id"],
    )
    add("visa_item (user_id, country, title) values (%s, 'us', 'V')", user_id)
    add("funding (user_id, programme_id, name) values (%s, %s, 'F')", user_id, programme["id"])
    add(
        "fit_item (user_id, programme_id, kind, name) values (%s, %s, 'lab', 'L')",
        user_id,
        programme["id"],
    )
    first = add(
        "task (user_id, application_id, title, due_date) values (%s, %s, 'T', current_date)",
        user_id,
        application["id"],
    )
    second = add("task (user_id, title, due_date) values (%s, 'T2', current_date)", user_id)
    add("expense (user_id, title) values (%s, 'E')", user_id)
    add("bin (user_id, kind, label, data) values (%s, 'expense', 'E', '{}')", user_id)
    add("budget (user_id, scope, amount) values (%s, 'overall', 1)", user_id)
    add(
        "exchange_rate (user_id, rate_date, base, quote, rate, source)"
        " values (%s, current_date, 'USD', 'INR', 84, 'manual')",
        user_id,
    )
    add(
        "task_dependency (user_id, task_id, depends_on_id) values (%s, %s, %s)",
        user_id,
        first["id"],
        second["id"],
    )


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
        "update app.role set ai_enabled = true",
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


def test_a_row_cannot_hang_off_another_users_record(database, admin_db, rows_for_alice, bob):
    education = admin_db.execute(
        "select id from app.education_record where user_id = %s", [rows_for_alice.id]
    ).fetchone()
    with pytest.raises(psycopg.errors.ForeignKeyViolation):
        with database.user(claims(bob)) as conn:
            conn.execute(
                "insert into app.subject_row (user_id, education_id) values (%s, %s)",
                [bob.id, education["id"]],
            )


def test_a_document_path_must_be_in_the_owners_folder(database, rows_for_alice, bob):
    with pytest.raises(psycopg.errors.CheckViolation):
        with database.user(claims(bob)) as conn:
            conn.execute(
                "insert into app.document (user_id, slot, title, filename, mime_type, size_bytes,"
                " sha256, storage_path) values (%s, 'other', 't', 't', 'application/pdf', 1, 'x',"
                " %s)",
                [bob.id, f"{rows_for_alice.id}/seed/original.pdf"],
            )


def test_the_browser_cannot_reach_stored_files(settings, auth, alice, bob):
    """No storage policies: even the owner goes through the backend."""
    path = f"{alice.id}/isolation/original.pdf"
    auth.storage.upload(path, b"%PDF-1.4 synthetic", "application/pdf")
    assert auth.storage.download(path)

    base = f"{settings.supabase_url}/storage/v1"
    for account in (alice, bob):
        headers = auth.as_user(account)
        for url in (
            f"{base}/object/documents/{path}",
            f"{base}/object/authenticated/documents/{path}",
            f"{base}/object/public/documents/{path}",
        ):
            assert httpx.get(url, headers=headers).status_code >= 400, url
        listed = httpx.post(
            f"{base}/object/list/documents", headers=headers, json={"prefix": alice.id}
        )
        assert listed.status_code >= 400 or listed.json() == []
        written = httpx.post(
            f"{base}/object/documents/{account.id}/direct.txt",
            headers={**headers, "Content-Type": "application/pdf"},
            content=b"direct",
        )
        assert written.status_code >= 400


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
