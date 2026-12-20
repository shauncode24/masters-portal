"""The faults found by the audit of 20 December 2026, each kept fixed."""

import io
import zipfile
from decimal import Decimal

from app.services import bin as bin_
from tests.test_planner import add_programme, ok
from tests.test_profile import MARKSHEET, get_profile, level, pdf, put, read, upload


def get(client, account, path):
    return ok(client.get(f"/api/{path}", headers=account.headers))


def post(client, account, path, body=None, status=200):
    return ok(client.post(f"/api/{path}", headers=account.headers, json=body or {}), status)


def expenses(client, account):
    return get(client, account, "finance/expenses?currency=USD")["expenses"]


def accept(client, account, programme):
    app = programme["application_id"]
    post(client, account, f"applications/{app}/offers", {"decision": "admitted", "response": "accepted"}, 201)
    plan = get(client, account, f"applications/{app}/accept-plan")
    keys = [x["key"] for x in plan["lines"] if not x["blocked"]]
    post(client, account, f"applications/{app}/accept-plan", {"keys": keys})


def admitted(client, account):
    post(client, account, "finance/starter", {"country": "us"}, 201)
    programme = add_programme(client, account, tuition_amount="20000", tuition_currency="USD", tuition_period="year",
                              duration_months=24, funds_proof_amount="50000")
    post(client, account, f"programmes/{programme['id']}/accept")
    return programme


def test_proof_of_funds_is_one_payment_and_a_plan_is_applied_once(client, alice):
    programme = admitted(client, alice)
    accept(client, alice, programme)
    accept(client, alice, programme)
    rows = expenses(client, alice)
    [funds] = [r for r in rows if r["title"].startswith("Proof of funds")]
    assert funds["recurrence"] == "none" and funds["category"] == "blocked_account"
    assert [r for r in rows if r["title"] == "Living costs"][0]["amount"] is None
    assert len([r for r in rows if r["title"].startswith("First semester tuition")]) == 1
    tasks = [t["title"] for t in get(client, alice, "tasks")]
    assert tasks.count("Start the visa and relocation checklist") == 1
    # The estimate already holds the tuition, and money to show is not money spent.
    [costs] = get(client, alice, "finance/programmes?currency=USD")["programmes"]
    assert Decimal(costs["total"]) == Decimal(costs["tuition_total"]) == Decimal("40000")


def test_switching_country_leaves_the_other_countrys_ticks_alone(client, alice):
    programme = add_programme(client, alice, country="de", university_name="TUM", aps_required=True)
    post(client, alice, f"programmes/{programme['id']}/accept")
    put(client, alice, "aps", {"status": "received"})
    ok(upload(client, alice, "aps", pdf(["certificate"])), 201)

    def aps():
        [item] = [d for d in get(client, alice, f"programmes/{programme['id']}")["documents"] if d["kind"] == "aps"]
        return item["status"]

    assert aps() == "drafted"
    for country in ("us", "de"):
        ok(client.patch("/api/me", headers=alice.headers, json={"country": country}))
    assert aps() == "drafted"


def test_an_unmet_requirement_is_not_ready(client, alice):
    post(client, alice, "profile/tests", {"name": "IELTS", "score": "5.0", "use_score": True}, 201)
    programme = add_programme(client, alice)
    path = f"programmes/{programme['id']}"
    programme = post(client, alice, f"{path}/requirements",
                     {"kind": "test", "label": "IELTS 7", "test_name": "IELTS", "min_value": "7"}, 201)
    for d in programme["documents"]:
        ok(client.patch(f"/api/checklist/{d['id']}", headers=alice.headers, json={"status": "final"}))
    for t in get(client, alice, path)["tasks"]:
        client.post(f"/api/tasks/{t['id']}/complete", headers=alice.headers)
    assert get(client, alice, path)["ready"] is False
    assert get(client, alice, "planner/summary")["applications_ready"] == 0
    refused = client.patch(f"/api/applications/{programme['application_id']}", headers=alice.headers,
                           json={"status": "submitted"})
    assert refused.status_code == 409 and "IELTS 7" in refused.json()["detail"]["message"]


def test_the_two_toefl_scales_are_not_compared(client, alice):
    post(client, alice, "profile/tests", {"name": "TOEFL", "score": "5.5", "use_score": True}, 201)
    programme = add_programme(client, alice)
    programme = post(client, alice, f"programmes/{programme['id']}/requirements",
                     {"kind": "test", "label": "TOEFL 90", "test_name": "TOEFL", "min_value": "90"}, 201)
    assert programme["requirements"][0]["verdict"] == "verify"


def test_a_restored_marksheet_brings_its_typed_values_back(client, worker, alice):
    profile, document = read(client, worker, alice, "school10", pdf(MARKSHEET))
    record = level(profile, "school10")
    subjects = record["subjects"]
    subjects[0]["marks"] = "82"
    body = {k: record[k] for k in ("board", "end_year", "printed_percentage")}
    put(client, alice, "education/school10", {**body, "institution": "Typed", "subjects": subjects})
    ok(client.delete(f"/api/documents/{document['id']}", headers=alice.headers))
    assert get_profile(client, alice)["educations"] == []

    [item] = get(client, alice, "bin")
    ok(client.post(f"/api/bin/{item['id']}/restore", headers=alice.headers))
    again = level(get_profile(client, alice), "school10")
    assert again["institution"] == "Typed" and again["subjects"][0]["marks"] == "82"


def test_a_deleted_expense_takes_the_paid_mark_and_gives_the_receipt_back(client, alice):
    programme = add_programme(client, alice, fee_amount="100", fee_currency="USD", fee_status="paid")
    post(client, alice, f"programmes/{programme['id']}/accept")
    [fee] = [r for r in expenses(client, alice) if r["category"] == "application_fee"]
    ok(upload(client, alice, f"receipt:{fee['id']}", pdf(["receipt"])), 201)

    def state():
        status = get(client, alice, f"programmes/{programme['id']}")["fee_status"]
        return status, [d["slot"] for d in get_profile(client, alice)["documents"]]

    ok(client.delete(f"/api/finance/expenses/{fee['id']}", headers=alice.headers), 204)
    assert state() == ("unpaid", ["other"])
    [item] = get(client, alice, "bin")
    ok(client.post(f"/api/bin/{item['id']}/restore", headers=alice.headers))
    assert state() == ("paid", [f"receipt:{fee['id']}"])


def test_the_worker_empties_old_bin_entries(client, alice, app, database, admin_db):
    document = ok(upload(client, alice, "sop", pdf(["old"])), 201)["documents"][0]
    ok(client.delete(f"/api/documents/{document['id']}", headers=alice.headers))
    admin_db.execute("update app.bin set created_at = now() - interval '31 days' where user_id = %s", [alice.id])
    admin_db.commit()
    bin_.purge_all_expired(database, app.state.storage)
    assert get(client, alice, "bin") == []


def test_renaming_a_university_leaves_no_empty_one_behind(client, alice, admin_db):
    programme = add_programme(client, alice)
    ok(client.patch(f"/api/programmes/{programme['id']}", headers=alice.headers,
                    json={"university_name": "Renamed University", "name": programme["name"]}))
    rows = admin_db.execute("select name from app.university where user_id = %s", [alice.id]).fetchall()
    assert len(rows) == 1


def test_the_export_holds_binned_files(client, worker, alice):
    document = ok(upload(client, alice, "sop", pdf(["binned"])), 201)["documents"][0]
    ok(client.delete(f"/api/documents/{document['id']}", headers=alice.headers))
    job = post(client, alice, "settings/export", status=202)
    while worker.run_once():
        pass
    reply = client.get(f"/api/settings/export/{job['id']}/download", headers=alice.headers)
    names = zipfile.ZipFile(io.BytesIO(reply.content)).namelist()
    assert "data.json" in names and any(n.startswith("files/bin/") for n in names)
