import json
import subprocess
import sys
import zipfile
from io import BytesIO
from pathlib import Path

import pytest

from app.worker.runner import Worker


@pytest.fixture(autouse=True)
def empty_queue(admin_db):
    """The worker takes any queued job, so leftovers from manual testing are parked."""
    admin_db.execute(
        "update app.job set status = 'failed', error = 'ParkedByTests' "
        "where status in ('queued', 'running')"
    )


def queue(admin_db, account, kind="test", **columns):
    names = ["user_id", "kind", *columns]
    row = admin_db.execute(
        f"insert into app.job ({', '.join(names)}) "
        f"values ({', '.join(['%s'] * len(names))}) returning id",
        [account.id, kind, *columns.values()],
    ).fetchone()
    return row["id"]


def job(admin_db, job_id):
    return admin_db.execute("select * from app.job where id = %s", [job_id]).fetchone()


def test_export_runs_and_holds_only_the_callers_data(client, worker, alice, bob):
    client.patch("/api/me", headers=alice.headers, json={"display_name": "Alice"})
    client.patch("/api/me", headers=bob.headers, json={"display_name": "Bob"})

    requested = client.post("/api/settings/export", headers=alice.headers)
    assert requested.status_code == 202
    job_id = requested.json()["id"]
    assert client.post("/api/settings/export", headers=alice.headers).json()["id"] == job_id

    url = f"/api/settings/export/{job_id}/download"
    assert client.get(url, headers=alice.headers).status_code == 404

    assert worker.run_once() is True
    finished = client.get(f"/api/jobs/{job_id}", headers=alice.headers).json()
    assert (finished["status"], finished["progress"]) == ("succeeded", 100)

    download = client.get(url, headers=alice.headers)
    assert download.status_code == 200
    assert "attachment" in download.headers["content-disposition"]
    with zipfile.ZipFile(BytesIO(download.content)) as archive:
        text = archive.read("data.json").decode()
    body = json.loads(text)
    assert body["account"]["email"] == alice.email
    assert body["tables"]["user_profile"][0]["display_name"] == "Alice"
    assert "Bob" not in text and bob.id not in text

    assert client.get(url, headers=bob.headers).status_code == 404
    assert client.get(f"/api/jobs/{job_id}", headers=bob.headers).status_code == 404


def test_a_new_export_replaces_the_old_one(client, worker, alice):
    def export():
        job_id = client.post("/api/settings/export", headers=alice.headers).json()["id"]
        worker.run_once()
        return job_id

    first, second = export(), export()
    assert first != second
    old = client.get(f"/api/settings/export/{first}/download", headers=alice.headers)
    new = client.get(f"/api/settings/export/{second}/download", headers=alice.headers)
    assert (old.status_code, new.status_code) == (404, 200)


def test_failures_are_retried_up_to_the_limit_and_logged(database, worker, admin_db, alice):
    def explode(context):
        raise ValueError("a message that could quote personal data")

    worker = Worker(database, worker.services, {"test": explode})
    job_id = queue(admin_db, alice, max_attempts=2)

    assert worker.run_once() is True
    first = job(admin_db, job_id)
    assert (first["status"], first["attempts"], first["error"]) == ("queued", 1, "ValueError")
    assert worker.run_once() is False, "the retry is delayed"

    admin_db.execute("update app.job set run_after = now() where id = %s", [job_id])
    assert worker.run_once() is True
    assert job(admin_db, job_id)["status"] == "failed"

    runs = admin_db.execute(
        "select detail from app.activity_log where job_id = %s order by created_at", [job_id]
    ).fetchall()
    assert [run["detail"]["outcome"] for run in runs] == ["retrying", "failed"]


def test_unknown_job_kind_fails_at_once(worker, admin_db, alice):
    job_id = queue(admin_db, alice, kind="no-such-kind")
    worker.run_once()
    assert job(admin_db, job_id)["status"] == "failed"


def test_two_workers_never_take_the_same_job(database, worker, admin_db, alice):
    job_id = queue(admin_db, alice)
    first, second = (Worker(database, worker.services, {}) for _ in range(2))

    assert first.claim()["id"] == job_id
    assert second.claim() is None


def test_abandoned_job_is_taken_over(database, worker, admin_db, alice):
    job_id = queue(admin_db, alice)
    Worker(database, worker.services, {}).claim()
    admin_db.execute(
        "update app.job set locked_until = now() - interval '1 second' where id = %s", [job_id]
    )

    assert Worker(database, worker.services, {"test": lambda context: {"done": True}}).run_once() is True
    finished = job(admin_db, job_id)
    assert (finished["status"], finished["attempts"]) == ("succeeded", 2)


def test_a_worker_that_lost_its_lease_cannot_overwrite(database, worker, admin_db, alice):
    job_id = queue(admin_db, alice)

    def stolen(context):
        admin_db.execute("update app.job set locked_by = 'someone-else' where id = %s", [job_id])
        return {"stale": True}

    Worker(database, worker.services, {"test": stolen}).run_once()
    untouched = job(admin_db, job_id)
    assert (untouched["status"], untouched["result"]) == ("running", None)
    admin_db.execute("update app.job set status = 'failed' where id = %s", [job_id])


def test_abandoned_job_out_of_attempts_is_failed(database, worker, admin_db, alice):
    job_id = queue(admin_db, alice, max_attempts=1)
    Worker(database, worker.services, {}).claim()
    admin_db.execute(
        "update app.job set locked_until = now() - interval '1 second' where id = %s", [job_id]
    )

    assert Worker(database, worker.services, {}).claim() is None
    assert job(admin_db, job_id)["error"] == "WorkerStopped"


def test_the_standalone_worker_starts():
    """A fresh interpreter, as `python -m app.worker` loads modules in a different order to the API."""
    api = Path(__file__).parents[1]
    subprocess.run([sys.executable, "-c", "import app.worker.__main__"], cwd=api, check=True)
