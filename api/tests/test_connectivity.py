"""Data shared across sections: the strict country toggle, automatic ticks, people reused, offers."""

from datetime import date, timedelta

from tests.test_planner import add_programme, ok
from tests.test_profile import pdf, upload


def country(client, account, code):
    return ok(client.patch("/api/me", headers=account.headers, json={"country": code}))


def test_the_other_country_is_invisible_and_refused(client, alice):
    us = add_programme(client, alice, university_name="MIT")
    de = add_programme(client, alice, university_name="TUM", country="de", name="MSc")
    # Germany is on now: the US programme is not listed and its page says where it belongs.
    assert [p["id"] for p in ok(client.get("/api/programmes", headers=alice.headers))["programmes"]] == [de["id"]]
    hidden = client.get(f"/api/programmes/{us['id']}", headers=alice.headers)
    assert hidden.status_code == 409 and hidden.json()["detail"]["code"] == "wrong_country"
    assert hidden.json()["detail"]["country"] == "us"
    # A write that names the other country is refused, and nothing is lost.
    refused = client.post("/api/programmes", headers=alice.headers, json={"university_name": "X", "country": "us", "name": "N"})
    assert refused.status_code == 409
    country(client, alice, "us")
    assert [p["id"] for p in ok(client.get("/api/programmes", headers=alice.headers))["programmes"]] == [us["id"]]
    assert ok(client.get(f"/api/programmes/{us['id']}", headers=alice.headers))["name"] == us["name"]


def test_german_only_things_are_not_there_in_us_mode(client, alice):
    country(client, alice, "us")
    assert client.put("/api/profile/aps", headers=alice.headers, json={"status": "applied"}).status_code == 409
    assert client.post("/api/profile/tests", headers=alice.headers, json={"name": "DMAT", "score": "300"}).status_code == 409
    country(client, alice, "de")
    ok(client.post("/api/profile/tests", headers=alice.headers, json={"name": "DMAT", "score": "300"}), 201)
    ok(client.post("/api/profile/tests", headers=alice.headers, json={"name": "IELTS", "score": "7"}), 201)
    country(client, alice, "us")
    names = [t["name"] for t in ok(client.get("/api/profile", headers=alice.headers))["tests"]]
    assert names == ["IELTS"]
    country(client, alice, "de")
    assert {t["name"] for t in ok(client.get("/api/profile", headers=alice.headers))["tests"]} == {"DMAT", "IELTS"}


def test_a_programme_can_move_to_the_other_country(client, alice):
    programme = add_programme(client, alice, university_name="Move U", tuition_currency="USD")
    plan = ok(client.get(f"/api/programmes/{programme['id']}/move", headers=alice.headers))
    assert plan["to_country"] == "de" and plan["keeps"]
    moved = ok(client.post(f"/api/programmes/{programme['id']}/move", headers=alice.headers))
    assert moved["country"] == "de"
    assert ok(client.get("/api/programmes", headers=alice.headers))["programmes"] == []
    country(client, alice, "de")
    listed = ok(client.get("/api/programmes", headers=alice.headers))["programmes"]
    assert [p["id"] for p in listed] == [programme["id"]] and listed[0]["university"]["country"] == "de"


def test_a_file_in_the_profile_ticks_the_checklist_and_can_be_undone(client, alice):
    programme = add_programme(client, alice)
    # The checklist is made by itself, once.
    detail = ok(client.get(f"/api/programmes/{programme['id']}", headers=alice.headers))
    kinds = {d["kind"]: d for d in detail["documents"]}
    assert "sop" in kinds and kinds["passport"]["status"] == "not_started"
    ok(upload(client, alice, "sop", pdf(["My statement"]), "sop.pdf"), 201)
    ok(client.put("/api/profile/personal", headers=alice.headers, json={"passport_number": "X0000000"}))
    ok(upload(client, alice, "passport", pdf(["My passport"]), "passport.pdf"), 201)
    detail = ok(client.get(f"/api/programmes/{programme['id']}", headers=alice.headers))
    after = {d["kind"]: d for d in detail["documents"]}
    # A statement is written for one application, so a file in the profile does not tick it.
    assert after["sop"]["status"] == "not_started"
    ticked = after["passport"]
    assert ticked["status"] == "drafted" and ticked["status_source"] == "auto" and ticked["document_id"]
    feed = ok(client.get("/api/activity", headers=alice.headers, params={"programme_id": programme["id"]}))
    assert any(a["automatic"] for a in feed)
    # A hand-set status is the owner's and stays.
    ok(client.patch(f"/api/checklist/{ticked['id']}", headers=alice.headers, json={"status": "not_started"}))
    again = ok(client.get(f"/api/programmes/{programme['id']}", headers=alice.headers))
    assert next(d for d in again["documents"] if d["kind"] == "passport")["status"] == "not_started"


def test_one_person_can_write_for_several_applications(client, alice):
    first = add_programme(client, alice, university_name="One")
    second = add_programme(client, alice, university_name="Two", name="Other")
    body = {"name": "Dr Rao", "email": "rao@example.test", "role": "Guide"}
    a = ok(client.post(f"/api/applications/{first['application_id']}/recommenders", headers=alice.headers, json=body), 201)
    b = ok(client.post(f"/api/applications/{second['application_id']}/recommenders", headers=alice.headers, json=body), 201)
    assert a["recommenders"][0]["referee_id"] == b["recommenders"][0]["referee_id"]
    people = ok(client.get("/api/referees", headers=alice.headers))
    assert len(people) == 1 and people[0]["attached"] == 2
    # Choosing the person again on the same application is refused, not duplicated.
    again = client.post(f"/api/applications/{first['application_id']}/recommenders", headers=alice.headers,
                        json={"referee_id": people[0]["id"]})
    assert again.status_code == 409


def test_answering_an_offer_proposes_changes_and_applies_only_the_chosen(client, alice):
    programme = add_programme(client, alice, tuition_amount="5000", tuition_currency="USD", tuition_period="semester",
                              duration_months=24)
    app = programme["application_id"]
    offered = ok(client.post(f"/api/applications/{app}/offers", headers=alice.headers, json={"decision": "admitted"}), 201)
    assert client.get(f"/api/applications/{app}/accept-plan", headers=alice.headers).status_code == 409
    ok(client.patch(f"/api/offers/{offered['offers'][0]['id']}", headers=alice.headers, json={"response": "accepted"}))
    plan = ok(client.get(f"/api/applications/{app}/accept-plan", headers=alice.headers))
    keys = {line["key"] for line in plan["lines"]}
    assert {"stage", "expense:tuition", "task:reply"} <= keys
    # Nothing has been applied yet.
    assert ok(client.get("/api/finance/expenses", headers=alice.headers))["expenses"] == [] or all(
        e["category"] != "tuition" for e in ok(client.get("/api/finance/expenses", headers=alice.headers))["expenses"])
    done = ok(client.post(f"/api/applications/{app}/accept-plan", headers=alice.headers, json={"keys": ["stage", "expense:tuition"]}))
    assert done["status"] == "enrolled"
    expenses = ok(client.get("/api/finance/expenses", headers=alice.headers))["expenses"]
    assert [e["amount"] for e in expenses if e["category"] == "tuition"] == ["5000"]


def test_requirements_can_be_copied_and_a_cgpa_rule_moves_to_the_grade_rule(client, alice):
    one = add_programme(client, alice, university_name="Same U", name="A")
    two = add_programme(client, alice, university_name="Same U", name="B")
    ok(client.post(f"/api/programmes/{one['id']}/requirements", headers=alice.headers,
                   json={"kind": "test", "label": "IELTS 6.5", "test_name": "IELTS", "min_value": "6.5"}), 201)
    copied = ok(client.post(f"/api/programmes/{two['id']}/copy-requirements/{one['id']}", headers=alice.headers))
    assert [r["label"] for r in copied["requirements"]] == ["IELTS 6.5"]
    again = ok(client.post(f"/api/programmes/{two['id']}/copy-requirements/{one['id']}", headers=alice.headers))
    assert len(again["requirements"]) == 1
    withcgpa = ok(client.post(f"/api/programmes/{two['id']}/requirements", headers=alice.headers,
                              json={"kind": "cgpa", "label": "CGPA 7.5", "min_value": "7.5"}), 201)
    rule = next(r for r in withcgpa["requirements"] if r["kind"] == "cgpa")
    moved = ok(client.post(f"/api/requirements/{rule['id']}/to-grade-rule", headers=alice.headers))
    assert moved["min_gpa"] == "7.5" and moved["gpa_scale"] == "10"
    assert all(r["kind"] != "cgpa" for r in moved["requirements"])


def test_search_covers_the_country_on_and_visa_items_follow_it(client, alice):
    add_programme(client, alice, university_name="Findable University", name="Quantum Computing", notes="special quokka note")
    add_programme(client, alice, university_name="Berliner Hochschule", country="de", name="Quokka Studies")
    country(client, alice, "us")
    groups = ok(client.get("/api/search", headers=alice.headers, params={"q": "quokka"}))
    texts = [h["text"] for g in groups for h in g["hits"]]
    assert any("Quantum Computing" in t for t in texts) and not any("Quokka Studies" in t for t in texts)
    visa = ok(client.get("/api/visa", headers=alice.headers))
    assert visa["country"] == "us" and any(i["template_key"] == "i20" for i in visa["items"])
    item = next(i for i in visa["items"] if i["template_key"] == "ds160")
    ok(client.patch(f"/api/visa/{item['id']}", headers=alice.headers, json={"status": "in_progress"}))
    country(client, alice, "de")
    assert client.patch(f"/api/visa/{item['id']}", headers=alice.headers, json={"status": "done"}).status_code == 409
    german = ok(client.get("/api/visa", headers=alice.headers))
    assert german["country"] == "de" and all(i["id"] != item["id"] for i in german["items"])


def test_a_paid_blocked_account_ticks_the_visa_step(client, alice):
    country(client, alice, "de")
    add_programme(client, alice, university_name="Visa U", country="de")
    visa = ok(client.get("/api/visa", headers=alice.headers))
    assert next(i for i in visa["items"] if i["template_key"] == "blocked")["status"] == "todo"
    ok(client.post("/api/finance/expenses", headers=alice.headers, json={
        "title": "Blocked account", "category": "blocked_account", "amount": "11000", "currency": "EUR",
        "status": "paid", "expense_date": str(date.today() - timedelta(days=1)), "country": "de"}), 201)
    visa = ok(client.get("/api/visa", headers=alice.headers))
    ticked = next(i for i in visa["items"] if i["template_key"] == "blocked")
    assert ticked["status"] == "done" and ticked["status_source"] == "auto"


def test_a_timeline_task_closes_itself_when_the_work_is_done(client, alice):
    programme = add_programme(client, alice, deadline=str(date.today() + timedelta(days=90)))
    app = programme["application_id"]
    ok(client.patch(f"/api/applications/{app}", headers=alice.headers, json={"fee_amount": "75", "fee_currency": "USD"}))
    before = {t["title"]: t for t in ok(client.get("/api/tasks", headers=alice.headers))}
    assert before["Pay the application fee"]["done"] is False
    ok(client.patch(f"/api/applications/{app}", headers=alice.headers, json={"fee_status": "paid"}))
    after = {t["title"]: t for t in ok(client.get("/api/tasks", headers=alice.headers))}
    assert after["Pay the application fee"]["done"] is True and after["Pay the application fee"]["auto_done"] is True
    # Taking the fee back to unpaid opens it again.
    ok(client.patch(f"/api/applications/{app}", headers=alice.headers, json={"fee_status": "unpaid"}))
    reopened = {t["title"]: t for t in ok(client.get("/api/tasks", headers=alice.headers))}
    assert reopened["Pay the application fee"]["done"] is False
