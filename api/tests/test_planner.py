"""Programmes, eligibility labels, the pipeline, tasks and the calendar."""

import threading
from datetime import date, timedelta
from decimal import Decimal
from uuid import UUID, uuid4

from app.services import eligibility, tasks, visa
from app.services.eligibility import Facts

TODAY = date(2026, 12, 15)


def ok(response, status=200):
    assert response.status_code == status, response.text
    return response.json() if response.content else None


def add_programme(client, account, **extra):
    body = {
        "university_name": "Test University", "country": "us", "name": "MS Computer Science",
        "intake_term": "fall", "intake_year": 2027, **extra,
    }
    # One country at a time: the toggle is put on the programme's country first.
    ok(client.patch("/api/me", headers=account.headers, json={"country": body["country"]}))
    return ok(client.post("/api/programmes", headers=account.headers, json=body), 201)


# Pure rules -------------------------------------------------------------------------------


def requirement(**values):
    base = {"id": "r", "kind": "other", "label": "x", "test_name": None, "min_value": None,
            "document_slot": None, "waived": False, "verified_on": TODAY}
    return {**base, **values}


def test_cgpa_is_compared_only_when_the_profile_has_one():
    r = requirement(kind="cgpa", min_value=Decimal("8"))
    assert eligibility.evaluate(r, Facts(cgpa=Decimal("8.5")), TODAY, False)[0] == "met"
    assert eligibility.evaluate(r, Facts(cgpa=Decimal("7.9")), TODAY, False)[0] == "not_met"
    assert eligibility.evaluate(r, Facts(), TODAY, False)[0] == "verify"
    assert eligibility.evaluate(requirement(kind="cgpa"), Facts(cgpa=Decimal(9)), TODAY, False)[0] == "unspecified"


def test_tests_expired_or_unscored_need_verification():
    r = requirement(kind="test", test_name="IELTS", min_value=Decimal("6.5"))
    assert eligibility.evaluate(r, Facts(tests={"ielts": ("7.0", False, None)}), TODAY, False)[0] == "met"
    assert eligibility.evaluate(r, Facts(tests={"ielts": ("Overall 6.0", False, None)}), TODAY, False)[0] == "not_met"
    assert eligibility.evaluate(r, Facts(tests={"ielts": ("7.0", True, TODAY)}), TODAY, False)[0] == "verify"
    assert eligibility.evaluate(r, Facts(tests={"ielts": (None, False, None)}), TODAY, False)[0] == "verify"
    assert eligibility.evaluate(r, Facts(), TODAY, False)[0] == "not_met"


def test_a_stale_or_flagged_source_downgrades_a_pass():
    r = requirement(kind="document", document_slot="sop")
    facts = Facts(uploaded={"sop"})
    assert eligibility.evaluate(r, facts, TODAY, False)[0] == "met"
    assert eligibility.evaluate(r, facts, TODAY, True)[0] == "verify"
    old = requirement(kind="document", document_slot="sop", verified_on=TODAY - timedelta(days=400))
    assert eligibility.evaluate(old, facts, TODAY, False)[0] == "verify"
    waived = requirement(kind="document", document_slot="sop", waived=True)
    assert eligibility.evaluate(waived, Facts(), TODAY, False)[0] == "met"


def test_missing_document_check_names_what_is_wrong():
    a, b, c, d = (uuid4() for _ in range(4))
    reqs = [
        requirement(id=a, kind="document", document_slot="sop"),
        requirement(id=b, kind="document", document_slot="lor"),
        requirement(id=c, kind="test", test_name="GRE"),
        requirement(id=d, kind="test", test_name="IELTS"),
    ]
    facts = Facts(uploaded={"lor"}, unreadable={"lor"},
                  tests={"gre": (None, False, None), "ielts": ("7", True, TODAY)})
    codes = {(c.requirement_id, c.code) for c in eligibility.missing_documents(reqs, facts)}
    assert codes == {(a, "missing"), (b, "unreadable"), (c, "incomplete"), (d, "expired")}


def test_monthly_recurrence_stays_inside_short_months():
    assert tasks.next_date(date(2027, 1, 31), "monthly") == date(2027, 2, 28)
    assert tasks.next_date(date(2026, 12, 15), "monthly") == date(2027, 1, 15)
    assert tasks.next_date(date(2026, 12, 15), "weekly") == date(2026, 12, 22)


# Programmes -------------------------------------------------------------------------------


def test_a_programme_starts_as_interested_with_history(client, alice):
    programme = add_programme(client, alice, deadline=str(TODAY + timedelta(days=30)))
    assert programme["status"] == "interested"
    assert programme["days_left"] == 30 + (TODAY - date.today()).days
    assert [h["to_status"] for h in programme["history"]] == ["interested"]
    again = add_programme(client, alice, name="MS Data Science")
    assert again["university"]["id"] == programme["university"]["id"]


def test_requirements_are_labelled_from_the_profile(client, alice):
    ok(client.put("/api/profile/grading-scale", headers=alice.headers, json={"entries": []}))
    ok(client.post("/api/profile/tests", headers=alice.headers,
                   json={"name": "IELTS", "score": "7.0", "use_score": True}), 201)
    programme = add_programme(client, alice)
    pid = programme["id"]
    for body in (
        {"kind": "test", "label": "IELTS 6.5", "test_name": "IELTS", "min_value": "6.5"},
        {"kind": "test", "label": "GRE", "test_name": "GRE", "min_value": "300"},
        {"kind": "other", "label": "Two letters"},
    ):
        programme = ok(client.post(f"/api/programmes/{pid}/requirements", headers=alice.headers, json=body), 201)
    verdicts = {r["label"]: r["verdict"] for r in programme["requirements"]}
    assert verdicts == {"IELTS 6.5": "met", "GRE": "not_met", "Two letters": "verify"}
    # The count also holds the application's own checks (the checklist files the profile lacks).
    count = programme["eligibility"]
    assert count["total"] == 3 + len(programme["admission_checks"]) and count["not_met"] >= 1 and count["verify"] >= 1
    # Documents are asked for on the application's checklist, not as requirements.
    refused = client.post(f"/api/programmes/{pid}/requirements", headers=alice.headers,
                          json={"kind": "document", "label": "SOP", "document_slot": "sop"})
    assert refused.status_code == 422
    assert "missing" in {c["code"] for c in programme["checks"]}
    assert programme["ready"] is False
    listed = ok(client.get("/api/programmes", headers=alice.headers))
    assert listed["programmes"][0]["eligibility"]["met"] >= 1


def test_status_changes_are_recorded_and_offers_move_the_stage(client, alice):
    programme = add_programme(client, alice)
    app = programme["application_id"]
    # With documents still open, the server lists them and waits for a second yes.
    refused = client.patch(f"/api/applications/{app}", headers=alice.headers, json={"status": "submitted"})
    assert refused.status_code == 409 and refused.json()["detail"]["code"] == "not_ready"
    changed = ok(client.patch(f"/api/applications/{app}", headers=alice.headers,
                              json={"status": "submitted", "status_note": "Sent", "confirm_submit": True}))
    assert changed["status"] == "submitted" and changed["submitted_on"] is not None
    assert [h["to_status"] for h in changed["history"]] == ["submitted", "interested"]
    offered = ok(client.post(f"/api/applications/{app}/offers", headers=alice.headers,
                             json={"decision": "admitted", "conditions": "Final transcript"}), 201)
    assert offered["status"] == "decision" and offered["offers"][0]["response"] == "pending"
    ok(client.patch(f"/api/programmes/{programme['id']}", headers=alice.headers, json={"status": "archived"}))


def test_programmes_are_private(client, alice, bob):
    programme = add_programme(client, alice)
    assert client.get(f"/api/programmes/{programme['id']}", headers=bob.headers).status_code == 404
    assert ok(client.get("/api/programmes", headers=bob.headers))["programmes"] == []
    assert client.delete(f"/api/programmes/{programme['id']}", headers=bob.headers).status_code == 404
    assert client.patch(f"/api/applications/{programme['application_id']}", headers=bob.headers,
                        json={"status": "preparing"}).status_code == 404


def test_deleting_the_last_programme_removes_its_university(client, admin_db, alice):
    programme = add_programme(client, alice)
    ok(client.delete(f"/api/programmes/{programme['id']}", headers=alice.headers), 204)
    left = admin_db.execute("select count(*) as n from app.university where user_id = %s", [alice.id]).fetchone()
    assert left["n"] == 0


# Tasks and the calendar -------------------------------------------------------------------


def add_task(client, account, **extra):
    body = {"title": "Do it", "due_date": str(date.today() + timedelta(days=3)), **extra}
    return ok(client.post("/api/tasks", headers=account.headers, json=body), 201)


def test_a_task_waits_for_what_it_depends_on(client, alice):
    first = add_task(client, alice, title="Attach documents")
    second = add_task(client, alice, title="Submit", depends_on=[first["id"]])
    assert second["blocked_by"] == ["Attach documents"]
    blocked = client.post(f"/api/tasks/{second['id']}/complete", headers=alice.headers)
    assert blocked.status_code == 409 and blocked.json()["detail"]["code"] == "task_blocked"
    ok(client.post(f"/api/tasks/{first['id']}/complete", headers=alice.headers))
    assert ok(client.post(f"/api/tasks/{second['id']}/complete", headers=alice.headers))["done"] is True


def test_dependency_loops_are_refused(client, alice):
    first = add_task(client, alice)
    second = add_task(client, alice, depends_on=[first["id"]])
    looped = client.patch(f"/api/tasks/{first['id']}", headers=alice.headers, json={"depends_on": [second["id"]]})
    assert looped.status_code == 422 and looped.json()["detail"]["code"] == "dependency_loop"


def test_completing_a_recurring_task_makes_the_next_one(client, alice):
    task = add_task(client, alice, recurrence="weekly")
    ok(client.post(f"/api/tasks/{task['id']}/complete", headers=alice.headers))
    open_tasks = [t for t in ok(client.get("/api/tasks", headers=alice.headers)) if not t["done"]]
    assert [t["due_date"] for t in open_tasks] == [str(date.fromisoformat(task["due_date"]) + timedelta(days=7))]


def test_a_task_can_be_postponed_and_deleted(client, alice):
    task = add_task(client, alice)
    moved = ok(client.patch(f"/api/tasks/{task['id']}", headers=alice.headers, json={"due_date": "2030-01-01", "notes": "later"}))
    assert moved["due_date"] == "2030-01-01" and moved["title"] == "Do it"
    ok(client.delete(f"/api/tasks/{task['id']}", headers=alice.headers), 204)
    bad = client.post("/api/tasks", headers=alice.headers, json={"title": "x", "due_date": "2030-01-01", "timezone": "Mars/Base"})
    assert bad.status_code == 422


def test_the_timeline_counts_back_from_the_deadline_once(client, alice):
    deadline = date.today() + timedelta(days=30)
    programme = add_programme(client, alice, deadline=str(deadline))
    path = f"/api/applications/{programme['application_id']}/timeline"
    # The app builds the timeline by itself, once, when a deadline is there.
    first = ok(client.post(path, headers=alice.headers, json={}), 201)
    assert first["created"] == 0 and len(first["tasks"]) == 4
    by_title = {t["title"]: t for t in first["tasks"]}
    assert by_title["Pay the application fee"]["due_date"] == str(deadline - timedelta(days=7))
    assert by_title["Submit the application"]["blocked_by"] == ["Pay the application fee"]
    second = ok(client.post(path, headers=alice.headers, json={}), 201)
    assert second["created"] == 0 and len(second["tasks"]) == 4
    no_deadline = add_programme(client, alice, name="No date")
    bad = client.post(f"/api/applications/{no_deadline['application_id']}/timeline", headers=alice.headers, json={})
    assert bad.status_code == 422


def test_calendar_merges_deadlines_tasks_and_tests_and_filters(client, alice):
    soon = date.today() + timedelta(days=10)
    add_programme(client, alice, university_name="Berlin Uni", country="de", name="MSc", deadline=str(soon))
    us = add_programme(client, alice, deadline=str(soon))
    add_task(client, alice, title="Pay fee", category="fee", application_id=us["application_id"])
    ok(client.post("/api/profile/tests", headers=alice.headers, json={"name": "GRE", "test_date": str(soon)}), 201)
    window = {"start": str(date.today()), "end": str(date.today() + timedelta(days=60))}
    # The US is on: only US dates are listed.
    everything = ok(client.get("/api/calendar", headers=alice.headers, params=window))
    assert {i["kind"] for i in everything} >= {"task", "deadline", "test"}
    assert {i["country"] for i in everything} <= {"us", None}
    assert [i["kind"] for i in everything if i["kind"] == "deadline"] == ["deadline"]
    ok(client.patch("/api/me", headers=alice.headers, json={"country": "de"}))
    germany = ok(client.get("/api/calendar", headers=alice.headers, params=window))
    assert [i["kind"] for i in germany if i["kind"] == "deadline"] == ["deadline"]
    assert not any(i["country"] == "us" for i in germany)
    ok(client.patch("/api/me", headers=alice.headers, json={"country": "us"}))
    fees = ok(client.get("/api/calendar", headers=alice.headers, params={**window, "category": "fee"}))
    assert "Pay fee" in [i["title"] for i in fees]
    assert client.get("/api/calendar", headers=alice.headers, params={"start": "2026-01-01", "end": "2030-01-01"}).status_code == 422


def test_reminders_respect_the_tasks_time_zone(admin_db, database, alice):
    from datetime import datetime, time
    from zoneinfo import ZoneInfo

    with database.owner(alice.id) as conn:
        for title, zone in (("Kolkata", "Asia/Kolkata"), ("Chicago", "America/Chicago")):
            conn.execute(
                "insert into app.task (user_id, title, due_date, due_time, timezone, remind_minutes) "
                "values (%s, %s, '2027-03-10', %s, %s, 60)", [alice.id, title, time(18, 0), zone])
        # 18:00 in Kolkata is 12:30 UTC; the reminder opens at 11:30 UTC.
        # 18:00 in Chicago is 00:00 UTC on the 11th (CDT); the reminder opens at 23:00 UTC.
        at = lambda hour, minute, day=10: datetime(2027, 3, day, hour, minute, tzinfo=ZoneInfo("UTC"))
        names = lambda moment: sorted(r.title for r in tasks.due_reminders(conn, alice.id, moment))
        assert names(at(11, 0)) == []
        assert names(at(11, 45)) == ["Kolkata"]
        # Once due it stays for a week, so it is not missed.
        assert names(at(13, 0)) == ["Kolkata"]
        assert names(at(23, 30)) == ["Chicago", "Kolkata"]
        assert names(at(0, 0, day=25)) == []


def test_summary_counts_the_pipeline_and_flags_what_needs_attention(client, alice):
    soon = date.today() + timedelta(days=5)
    programme = add_programme(client, alice, deadline=str(soon))
    ok(client.patch(f"/api/applications/{programme['application_id']}", headers=alice.headers, json={"status": "preparing"}))
    add_task(client, alice, title="Old", due_date=str(date.today() - timedelta(days=2)))
    summary = ok(client.get("/api/planner/summary", headers=alice.headers))
    counts = {s["status"]: s["count"] for s in summary["pipeline"]}
    assert counts["preparing"] == 1 and counts["interested"] == 0
    kinds = " ".join(a["title"] for a in summary["attention"])
    assert "Overdue: Old" in kinds and "is due in 5 days" in kinds
    open_now = [t for t in ok(client.get("/api/tasks", headers=alice.headers)) if not t["done"]]
    assert summary["open_tasks"] == len(open_now) and "Old" in [t["title"] for t in open_now]


def test_two_requests_cannot_log_the_same_visa_tick_twice(client, admin_db, database, alice):
    ok(client.patch("/api/me", headers=alice.headers, json={"intake": {"us": {"term": "fall", "year": 2027}}}))
    ok(client.get("/api/visa", headers=alice.headers))
    facts = Facts(country="us", target_intake=("fall", 2027), passport_expiry=date(2032, 1, 1))
    with database.owner(alice.id) as first:
        visa.sync(first, UUID(alice.id), facts)
        # The second request starts while the first has not committed, so it still sees "todo".
        def second():
            with database.owner(alice.id) as conn:
                visa.sync(conn, UUID(alice.id), facts)
        other = threading.Thread(target=second)
        other.start()
        other.join(timeout=1)
    other.join(timeout=10)
    logged = admin_db.execute(
        "select count(*) as n from app.activity_log where user_id = %s and action = 'auto.visa_done'", [alice.id]
    ).fetchone()["n"]
    assert logged == 1


def test_visa_steps_say_what_they_usually_follow(client, alice):
    items = {i["template_key"]: i for i in ok(client.get("/api/visa", headers=alice.headers))["items"]}
    assert items["sevis"]["after"] == [items["i20"]["title"]]
    assert items["offer"]["after"] == []
