"""The fuller university record: grade conversion, test sections, checklist, letters, funding, cost."""

from datetime import date, timedelta
from decimal import Decimal

from app.services import eligibility
from app.services.eligibility import Facts

from test_planner import TODAY, add_programme, ok, requirement

# Pure rules -------------------------------------------------------------------------------


def test_german_grade_uses_the_modified_bavarian_formula():
    # 8 of 10 with 4 as the lowest pass: 1 + 3 * (10 - 8) / (10 - 4) = 2.0
    assert eligibility.german_grade(Decimal(8), Decimal(10), Decimal(4)) == Decimal("2.00")
    assert eligibility.german_grade(Decimal(10), Decimal(10), Decimal(4)) == Decimal("1.00")
    assert eligibility.german_grade(Decimal(4), Decimal(10), Decimal(4)) == Decimal("4.00")
    # A grade above the top of the scale, or a scale with no room, gives nothing.
    assert eligibility.german_grade(Decimal(11), Decimal(10), Decimal(4)) is None
    assert eligibility.german_grade(Decimal(5), Decimal(4), Decimal(4)) is None


def test_the_minimum_grade_is_read_in_the_right_direction():
    facts = Facts(cgpa=Decimal(8), cgpa_top=Decimal(10))
    german = {"min_gpa": Decimal("2.5"), "gpa_scale": "de", "pass_grade": Decimal(4)}
    assert eligibility.admission_checks(german, facts)[0].verdict == "met"
    strict = {**german, "min_gpa": Decimal("1.5")}
    assert eligibility.admission_checks(strict, facts)[0].verdict == "not_met"
    four = {"min_gpa": Decimal("3.0"), "gpa_scale": "4"}
    assert eligibility.admission_checks(four, facts)[0].verdict == "met"  # 8/10 of 4 is 3.2
    # Without the lowest pass the German grade cannot be made, and it says so instead of guessing.
    no_pass = {"min_gpa": Decimal("2.5"), "gpa_scale": "de"}
    assert eligibility.admission_checks(no_pass, facts)[0].verdict == "verify"
    assert eligibility.admission_checks(four, Facts())[0].verdict == "verify"


def test_policy_checks_look_at_the_profile():
    p = {"gre_policy": "required", "gmat_policy": "optional", "aps_required": True}
    keys = {c.key: c.verdict for c in eligibility.admission_checks(p, Facts(country="de"))}
    assert keys == {"gre": "not_met", "aps": "not_met"}
    have = Facts(country="de", tests={"gre": ("320", False, None)}, aps_received=True)
    assert {c.verdict for c in eligibility.admission_checks(p, have)} == {"met"}


def test_ielts_sections_and_validity_are_checked():
    r = requirement(kind="test", test_name="IELTS", min_value=Decimal("6.5"),
                    section_min=Decimal("6.0"), validity_months=24)
    base = dict(tests={"ielts": ("7.0", False, None)}, test_dates={"ielts": TODAY - timedelta(days=60)})
    good = Facts(**base, test_sections={"ielts": {"listening": "7.0", "reading": "6.5"}})
    assert eligibility.evaluate(r, good, TODAY, False)[0] == "met"
    weak = Facts(**base, test_sections={"ielts": {"listening": "5.5", "reading": "7"}})
    verdict, message = eligibility.evaluate(r, weak, TODAY, False)
    assert verdict == "not_met" and "Listening 5.5" in message
    assert eligibility.evaluate(r, Facts(**base), TODAY, False)[0] == "verify"
    old = Facts(tests=base["tests"], test_dates={"ielts": TODAY - timedelta(days=900)},
                test_sections={"ielts": {"listening": "7"}})
    assert eligibility.evaluate(r, old, TODAY, False)[0] == "verify"


# Through the API --------------------------------------------------------------------------


def test_the_form_saves_the_whole_record_and_the_application_with_it(client, alice):
    programme = add_programme(
        client, alice, country="de", university_name="TU Munich", department="Informatics", credits="120",
        gpa_scale="de", min_gpa="2.5", gre_policy="optional", aps_required=True, lor_deadline="2027-01-10",
        semester_contribution="150", living_cost_monthly="934", funds_proof_amount="11208",
        thesis_requirement="thesis", internship_option="optional", portal_name="TUMonline",
        portal_username="me@example.test", fee_amount="75", fee_status="paid", fee_paid_on="2026-12-01",
        status="preparing",
    )
    assert programme["department"] == "Informatics" and programme["credit_unit"] == "ects"
    assert programme["portal_name"] == "TUMonline" and programme["fee_status"] == "paid"
    assert programme["status"] == "preparing"
    assert [d["key"] for d in programme["key_dates"]] == ["lor_deadline"]
    # Clearing a value on the form clears it; the currency and stage are never emptied.
    edited = ok(client.patch(f"/api/programmes/{programme['id']}", headers=alice.headers,
                             json={"department": "", "fee_status": "", "portal_name": ""}))
    assert edited["department"] is None and edited["fee_status"] == "paid" and edited["portal_name"] is None


def test_the_checklist_is_added_once_and_gates_readiness(client, alice):
    programme = add_programme(client, alice, country="de", university_name="TUM")
    app = programme["application_id"]
    listed = ok(client.post(f"/api/applications/{app}/checklist", headers=alice.headers, json={}), 201)
    kinds = [d["kind"] for d in listed["documents"]]
    assert "aps" in kinds and "motivation_letter" in kinds and listed["documents_total"] == len(kinds)
    again = ok(client.post(f"/api/applications/{app}/checklist", headers=alice.headers, json={}), 201)
    assert len(again["documents"]) == len(kinds)
    assert again["ready"] is False
    for d in again["documents"]:
        again = ok(client.patch(f"/api/checklist/{d['id']}", headers=alice.headers, json={"status": "final"}))
    assert again["documents_done"] == again["documents_total"]
    # The timeline the app made still has open steps; once they are done the application is ready.
    for t in again["tasks"]:
        if not t["done"]:
            client.post(f"/api/tasks/{t['id']}/complete", headers=alice.headers)
    assert ok(client.get(f"/api/programmes/{programme['id']}", headers=alice.headers))["ready"] is True
    duplicate = client.post(f"/api/applications/{app}/documents", headers=alice.headers, json={"kind": "cv", "label": "CV"})
    assert duplicate.status_code == 409


def test_recommenders_are_tracked_from_ask_to_letter(client, alice):
    programme = add_programme(client, alice)
    app = programme["application_id"]
    with_one = ok(client.post(f"/api/applications/{app}/recommenders", headers=alice.headers,
                              json={"name": "Dr Rao", "role": "Project guide", "status": "requested",
                                    "requested_on": "2026-12-01", "due_on": "2027-01-05"}), 201)
    assert with_one["recommenders_total"] == 1 and with_one["recommenders_done"] == 0 and with_one["ready"] is False
    letter = with_one["recommenders"][0]
    sent = ok(client.patch(f"/api/recommenders/{letter['id']}", headers=alice.headers, json={"status": "submitted"}))
    assert sent["recommenders_done"] == 1 and sent["recommenders"][0]["submitted_on"] == date.today().isoformat()
    for d in sent["documents"]:
        client.patch(f"/api/checklist/{d['id']}", headers=alice.headers, json={"status": "final"})
    sent = ok(client.get(f"/api/programmes/{programme['id']}", headers=alice.headers))
    for t in sent["tasks"]:
        if not t["done"]:
            client.post(f"/api/tasks/{t['id']}/complete", headers=alice.headers)
    assert ok(client.get(f"/api/programmes/{programme['id']}", headers=alice.headers))["ready"] is True
    assert client.post(f"/api/applications/{app}/recommenders", headers=alice.headers, json={"role": "x"}).status_code == 422


def test_funding_and_fit_items_belong_to_the_programme(client, alice, bob):
    programme = add_programme(client, alice)
    pid = programme["id"]
    with_funding = ok(client.post(f"/api/programmes/{pid}/funding", headers=alice.headers,
                                  json={"name": "DAAD", "amount": "934", "currency": "USD", "period": "month",
                                        "deadline": "2027-01-15", "status": "awarded"}), 201)
    assert with_funding["funding"][0]["name"] == "DAAD"
    assert "funding:" + with_funding["funding"][0]["id"] in [d["key"] for d in with_funding["key_dates"]]
    fit = ok(client.post(f"/api/programmes/{pid}/fit", headers=alice.headers,
                         json={"kind": "professor", "name": "Prof. Weiss", "interest": "high"}), 201)
    assert fit["fit_items"][0]["interest"] == "high"
    item = fit["fit_items"][0]["id"]
    # Another user can neither read, change nor add to them.
    assert client.patch(f"/api/fit/{item}", headers=bob.headers, json={"name": "x"}).status_code == 404
    assert client.post(f"/api/programmes/{pid}/funding", headers=bob.headers, json={"name": "x"}).status_code == 404
    assert client.delete(f"/api/funding/{with_funding['funding'][0]['id']}", headers=bob.headers).status_code == 404
    gone = ok(client.delete(f"/api/fit/{item}", headers=alice.headers))
    assert gone["fit_items"] == []


def test_the_cost_adds_what_is_known_and_names_what_is_not(client, alice):
    programme = add_programme(
        client, alice, country="de", tuition_currency="EUR", duration_months=24, tuition_amount="0",
        tuition_period="semester", semester_contribution="150", living_cost_monthly="900",
        fee_amount="75", fee_currency="EUR",
    )
    cost = programme["cost"]
    lines = {line["key"]: line["amount"] for line in cost["lines"]}
    # Four semesters of 150, 24 months of 900, one fee of 75.
    assert lines == {"tuition": "0", "contribution": "600", "living": "21600", "fee": "75"}
    assert cost["total"] == "22275" and cost["net"] == "22275" and cost["missing"] == []
    ok(client.post(f"/api/programmes/{programme['id']}/funding", headers=alice.headers,
                   json={"name": "Stipend", "amount": "500", "currency": "EUR", "period": "month", "status": "awarded"}), 201)
    ok(client.post(f"/api/programmes/{programme['id']}/funding", headers=alice.headers,
                   json={"name": "Only applied", "amount": "9999", "currency": "EUR", "period": "total", "status": "applied"}), 201)
    after = ok(client.get(f"/api/programmes/{programme['id']}", headers=alice.headers))["cost"]
    # Only the award counts: 24 months of 500.
    assert after["funding"] == "12000" and after["net"] == "10275"
    partial = add_programme(client, alice, name="No figures")["cost"]
    assert {"tuition", "living costs", "application fee"} <= set(partial["missing"])
    assert partial["within_budget"] is None


def test_a_decision_shows_as_the_outcome_and_enrolled_is_a_stage(client, alice):
    programme = add_programme(client, alice)
    app = programme["application_id"]
    offered = ok(client.post(f"/api/applications/{app}/offers", headers=alice.headers,
                             json={"decision": "waitlisted"}), 201)
    assert offered["outcome"] == "waitlisted"
    listed = ok(client.get("/api/programmes", headers=alice.headers))["programmes"][0]
    assert listed["outcome"] == "waitlisted"
    enrolled = ok(client.patch(f"/api/applications/{app}", headers=alice.headers, json={"status": "enrolled"}))
    assert enrolled["status"] == "enrolled"


def test_extra_deadlines_reach_the_calendar(client, alice):
    day = date.today() + timedelta(days=20)
    add_programme(client, alice, lor_deadline=str(day), decision_date=str(day + timedelta(days=30)))
    items = ok(client.get("/api/calendar", headers=alice.headers,
                          params={"start": str(day), "end": str(day)}))
    assert [(i["title"], i["category"]) for i in items] == [("Recommendation letters due: MS Computer Science", "lor")]


def test_a_ranking_is_kept_on_the_university_and_can_be_cleared(client, alice):
    first = add_programme(client, alice, ranking=42)
    assert first["university"]["ranking"] == 42
    url = f"/api/programmes/{first['id']}"
    # Saving without the field leaves it; sending it empty removes it.
    kept = ok(client.patch(url, headers=alice.headers, json={"city": "Elsewhere"}))
    assert kept["university"]["ranking"] == 42
    cleared = ok(client.patch(url, headers=alice.headers, json={"ranking": None}))
    assert cleared["university"]["ranking"] is None


def test_preparation_and_submission_are_separate(client, alice):
    # A new programme comes with its checklist.
    programme = add_programme(client, alice, university_name="MIT")
    cv = next(d for d in programme["documents"] if d["kind"] == "cv")
    assert (cv["status"], cv["submission"], cv["file"], cv["attention"]) == ("not_started", "not_submitted", "missing", None)

    def edit(**body):
        changed = ok(client.patch(f"/api/checklist/{cv['id']}", headers=alice.headers, json=body))
        return next(d for d in changed["documents"] if d["id"] == cv["id"])

    assert edit(status="drafted")["attention"] == "No file selected"
    # Sending makes it final; taking "final" back means it was not sent.
    sent = edit(submission="submitted")
    assert (sent["status"], sent["submission"]) == ("final", "submitted")
    assert edit(submission="accepted")["submission"] == "accepted"
    back = edit(status="drafted")
    assert (back["status"], back["submission"]) == ("drafted", "not_submitted")


def test_two_documents_cannot_share_a_name(client, alice):
    programme = add_programme(client, alice, country="de", university_name="TUM")
    app = programme["application_id"]
    again = client.post(f"/api/applications/{app}/documents", headers=alice.headers,
                        json={"kind": "other", "label": "motivation letter"})
    assert again.status_code == 409
    cv = next(d for d in programme["documents"] if d["kind"] == "cv")
    renamed = client.patch(f"/api/checklist/{cv['id']}", headers=alice.headers, json={"label": "Passport"})
    assert renamed.status_code == 409
    labels = [a["label"] for a in programme["next_actions"]]
    assert len(labels) == len(set(labels))


def test_an_uploaded_passport_counts_without_a_typed_number(client, alice):
    from io import BytesIO

    from PIL import Image

    picture = BytesIO()
    Image.new("RGB", (40, 40), "white").save(picture, "PNG")
    ok(client.post("/api/documents", headers=alice.headers, data={"slot": "passport"},
                   files={"file": ("passport.png", picture.getvalue(), "image/png")}), 201)
    programme = add_programme(client, alice, university_name="MIT")
    item = next(d for d in programme["documents"] if d["kind"] == "passport")
    assert item["have"] is True and item["file"] == "available"
    assert not [line for line in programme["fit"]["need"] if line["label"] == "Passport"]


def test_exams_on_the_form_keep_the_typed_overall_and_each_part(client, alice):
    programme = add_programme(client, alice, university_name="MIT", exams=[
        {"test_name": "IELTS", "min_value": "7", "section_mins": {"Writing": "6.5", "Reading": "6"}},
    ])
    [ielts] = programme["requirements"]
    assert (ielts["label"], float(ielts["min_value"])) == ("IELTS 7", 7)
    assert ielts["section_mins"] == {"Writing": 6.5, "Reading": 6}

    def save(exams):
        return ok(client.patch(f"/api/programmes/{programme['id']}", headers=alice.headers, json={"exams": exams}))

    # No overall typed: none is made up from the parts.
    changed = save([{"id": ielts["id"], "test_name": "IELTS", "min_value": "", "section_mins": {"Writing": "6"}},
                    {"test_name": "My entrance test", "min_value": "50"}])
    first, second = changed["requirements"]
    assert (first["id"], first["min_value"], first["label"]) == (ielts["id"], None, "IELTS score")
    assert second["label"] == "My entrance test 50"
    # Saving without the list leaves them; an empty list removes them.
    untouched = ok(client.patch(f"/api/programmes/{programme['id']}", headers=alice.headers, json={"city": "Boston"}))
    assert len(untouched["requirements"]) == 2
    assert save([])["requirements"] == []


def test_next_actions_and_search_name_the_section(client, alice):
    programme = add_programme(client, alice, university_name="MIT", fee_amount="90")
    assert [a["sub"] for a in programme["next_actions"] if a["label"] == "Pay the application fee"] == ["portal"]
    ok(client.post(f"/api/programmes/{programme['id']}/requirements", headers=alice.headers,
                   json={"kind": "test", "label": "Zebra score", "test_name": "IELTS", "min_value": "7"}), 201)
    found = ok(client.get("/api/search", headers=alice.headers, params={"q": "Zebra"}))
    assert "Zebra" in str(found) and "tab=admission&sub=yours" in str(found)
