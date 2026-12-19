"""The Copilot: nothing sensitive leaves, nothing is written without a click.

Groq is replaced by a fake that records every request, so no test uses the real service or a key.
"""

import json
from datetime import date, timedelta

import httpx
import pytest
from pydantic import SecretStr

from app.agents import dates, guard, requirements, tools
from app.agents.groq import Groq

TODAY = date(2026, 12, 18)  # a Friday


def ok(response, status=200):
    assert response.status_code == status, response.text
    return response.json() if response.content else None


# The fake service -------------------------------------------------------------------------


def _sse(delta: dict) -> str:
    return "data: " + json.dumps({"choices": [{"index": 0, "delta": delta}]}) + "\n\n"


def say(text: str):
    return httpx.Response(200, text=_sse({"content": text}) + "data: [DONE]\n\n")


def call(*calls: tuple[str, dict]):
    parts = [
        {"index": n, "id": f"call_{n}", "function": {"name": name, "arguments": json.dumps(args)}}
        for n, (name, args) in enumerate(calls)
    ]
    return httpx.Response(200, text=_sse({"tool_calls": parts}) + "data: [DONE]\n\n")


class Fake:
    def __init__(self):
        self.bodies: list[dict] = []
        self.raw: list[str] = []
        self.replies: list = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.raw.append(request.content.decode())
        self.bodies.append(json.loads(request.content))
        reply = self.replies.pop(0) if self.replies else say("Done.")
        return reply() if callable(reply) else reply

    @property
    def everything_sent(self) -> str:
        return json.dumps(self.bodies, ensure_ascii=False)


@pytest.fixture
def fake(app, settings, monkeypatch):
    fake = Fake()
    keyed = settings.model_copy(update={"groq_api_key": SecretStr("test-key")})
    monkeypatch.setitem(app.state._state, "groq", Groq(keyed, httpx.MockTransport(fake)))
    return fake


@pytest.fixture
def no_key(app, settings, monkeypatch):
    keyless = settings.model_copy(update={"groq_api_key": SecretStr("")})
    monkeypatch.setitem(app.state._state, "groq", Groq(keyless))


def enable(client, account, admin_db, **switches):
    admin_db.execute("update app.role set ai_enabled = true where user_id = %s", [account.id])
    ok(client.put("/api/copilot/settings", headers=account.headers, json={"enabled": True, **switches}))


def events(response) -> list[dict]:
    assert response.status_code == 200, response.text
    return [json.loads(line[5:]) for line in response.text.splitlines() if line.startswith("data:")]


def ask(client, account, text, **extra):
    return events(client.post("/api/copilot/messages", headers=account.headers, json={"text": text, **extra}))


def add_programme(client, account, **extra):
    body = {"university_name": "Northfield University", "country": "us", "name": "MS Computer Science", **extra}
    return ok(client.post("/api/programmes", headers=account.headers, json=body), 201)


# Every value here must never appear in an outgoing request.
SECRET = {
    "legal_name": "Zyxandra Quillfeather",
    "phone": "+91 98765 43210",
    "contact_email": "zq.private@example.test",
    "address": "77 Marigold Heights, Kestrel Colony",
    "passport_number": "K7654321",
    "date_of_birth": "2001-03-09",
    "passport_expiry_date": "2031-07-23",
    "nationality": "Ruritanian",
}
REFEREE = {"name": "Dr Obadiah Thistlewood", "email": "obadiah@faculty.example.test"}
LEAKS = [
    "Zyxandra", "Quillfeather", "98765", "43210", "zq.private", "Marigold", "Kestrel", "K7654321", "7654321",
    "2001-03-09", "9 March 2001", "2031-07-23", "Ruritanian", "Obadiah", "Thistlewood", "obadiah@",
    "APPREF-99881", "portaluser-zq", "apply.northfield.example/secret", "APSCERT55501",
]


def seed_secrets(client, account):
    headers = account.headers
    ok(client.put("/api/profile/personal", headers=headers, json=SECRET))
    programme = add_programme(
        client, account, deadline=str(date.today() + timedelta(days=20)), intake_term="fall", intake_year=2031,
        portal_url="https://apply.northfield.example/secret", portal_username="portaluser-zq",
        reference="APPREF-99881",
        notes="Call Obadiah Thistlewood on +91 98765 43210, passport K7654321, born 9 March 2001.",
    )
    application = programme["application_id"]
    ok(client.post(f"/api/applications/{application}/recommenders", headers=headers,
                   json={**REFEREE, "due_on": str(date.today() + timedelta(days=5))}), 201)
    ok(client.post("/api/tasks", headers=headers, json={
        "title": "Email Obadiah Thistlewood about K7654321", "due_date": str(date.today() + timedelta(days=2)),
        "application_id": application, "notes": "obadiah@faculty.example.test",
    }), 201)
    return programme


def every_tool(programme_ref="P1"):
    return [(t["function"]["name"], {"ref": programme_ref, "days": 90, "title": "x"}) for t in tools.DEFINITIONS]


# Pure rules -------------------------------------------------------------------------------


def test_the_filter_removes_patterns_and_leaves_ordinary_records_alone():
    nothing = guard.Secrets()
    for text in (
        "mail me at someone@example.com", "call +91 98765 43210", "ring 9876543210", "passport K1234567",
        "Aadhaar 2345 6789 0123", "PAN ABCDE1234F", "card 4111 1111 1111 1111", "key gsk_abcdefghijklmnop",
        "id 123e4567-e89b-12d3-a456-426614174000",
    ):
        cleaned, found = guard.clean(text, nothing)
        assert found and "[removed:" in cleaned, text
    for text in (
        "MA102 Engineering Mathematics II, 4 credits", "due 2027-01-15, 28 days", "INR 1,250,000 budget",
        "IELTS 7.5 and GRE 325", "total 1250000.00", "I-20 and DS-160", "Fall 2027",
    ):
        assert guard.clean(text, nothing) == (text, []), text


def test_the_filter_knows_the_owners_values_in_their_usual_forms():
    secrets = guard.Secrets()
    secrets.add_date("date of birth", date(2001, 3, 9))
    secrets.add_code("passport number", "K7654321")
    secrets.add("name", "Zyxandra Quillfeather", words=True)
    for text in (
        "born 2001-03-09", "born 09/03/2001", "born 9th March 2001", "born March 9, 2001", "K 765 4321",
        "k-7654321", "ZYXANDRA said", "Quillfeather's form",
    ):
        assert guard.clean(text, secrets)[1], text


def test_only_the_filter_can_build_a_request(app, settings):
    keyed = Groq(settings.model_copy(update={"groq_api_key": SecretStr("k")}))
    with pytest.raises(TypeError):
        next(keyed.stream({"messages": []}))


@pytest.mark.parametrize(("words", "expected"), [
    ("today", TODAY), ("tomorrow", date(2026, 12, 19)), ("next Friday", date(2026, 12, 25)),
    ("this friday", TODAY), ("on Monday", date(2026, 12, 21)), ("in two weeks", date(2027, 1, 1)),
    ("in 3 days", date(2026, 12, 21)), ("25 Dec", date(2026, 12, 25)), ("Jan 5th", date(2027, 1, 5)),
    ("5/2/2027", date(2027, 2, 5)), ("end of month", date(2026, 12, 31)), ("next month", date(2027, 1, 18)),
    ("soon", None), ("31 Feb", None), ("", None),
])
def test_dates_follow_fixed_rules(words, expected):
    assert dates.parse(words, TODAY) == expected


def test_suggested_requirements_must_quote_the_pasted_text():
    pasted = "Applicants need an IELTS score of at least 6.5 overall.\nA background in “computer science” is expected."
    raw = [
        {"kind": "test", "label": "IELTS 6.5", "min_value": 6.5, "test_name": "IELTS",
         "quote": "IELTS score of at least 6.5 overall."},
        {"kind": "other", "label": "CS background", "quote": 'A background in "computer science" is expected.'},
        {"kind": "cgpa", "label": "CGPA 8", "min_value": 8, "quote": "A minimum CGPA of 8 is required."},
        {"kind": "test", "label": "IELTS 7", "min_value": 7, "quote": "IELTS score of at least 6.5 overall."},
    ]
    found = requirements.checked(raw, pasted, None)
    assert [(r.label, r.min_value) for r in found] == [("IELTS 6.5", 6.5), ("CS background", None), ("IELTS 7", None)]


# What leaves ------------------------------------------------------------------------------


def test_no_never_sent_value_leaves_even_with_every_switch_on(client, alice, admin_db, fake):
    programme = seed_secrets(client, alice)
    enable(client, alice, admin_db, academics=True, money=True, notes=True)
    fake.replies = [call(*every_tool()[:4]), call(*every_tool()[4:]), say("See [P1].")]
    question = "What is due, what do I spend, visa, my marks and where do I upload for Northfield University?"
    done = ask(client, alice, question, page={"programme_id": programme["id"]})[-1]
    assert done["type"] == "done", done
    ask(client, alice, "And next week?", conversation_id=_chat_id(client, alice))
    events(client.post("/api/copilot/summary", headers=alice.headers, json={}))

    assert len(fake.bodies) >= 4
    sent = fake.everything_sent
    assert "Northfield University" in sent
    for marker in [*LEAKS, alice.id, alice.email, programme["id"], programme["application_id"]]:
        assert marker.lower() not in sent.lower(), marker
    # What the screen offers to show is what was sent.
    shown = ok(client.get(f"/api/copilot/messages/{done['message']['id']}/sent", headers=alice.headers))
    for marker in LEAKS:
        assert marker.lower() not in json.dumps(shown).lower()


def _chat_id(client, account):
    return ok(client.get("/api/copilot/conversations", headers=account.headers))[-1]["id"]


def test_marks_money_and_notes_need_their_switches(client, alice, admin_db, fake):
    add_programme(client, alice, notes="PRIVATE-NOTE-MARKER")
    ok(client.post("/api/profile/tests", headers=alice.headers, json={"name": "IELTS", "score": "7.77"}), 201)
    ok(client.post("/api/finance/expenses", headers=alice.headers, json={
        "title": "MONEY-MARKER", "amount": "43219", "currency": "INR", "status": "planned",
        "expense_date": str(date.today() + timedelta(days=3)),
    }), 201)
    question = "What is due, what do I spend and what is my IELTS score for Northfield University?"

    enable(client, alice, admin_db)
    fake.replies = [call(("get_money", {}), ("get_profile", {})), say("Not shared.")]
    ask(client, alice, question)
    off = fake.everything_sent
    for marker in ("MONEY-MARKER", "43219", "7.77", "PRIVATE-NOTE-MARKER"):
        assert marker not in off, marker

    enable(client, alice, admin_db, academics=True, money=True, notes=True)
    fake.bodies.clear()
    ask(client, alice, question)
    on = fake.everything_sent
    for marker in ("MONEY-MARKER", "7.77", "PRIVATE-NOTE-MARKER"):
        assert marker in on, marker


def test_an_answer_that_used_a_switch_is_not_resent_once_it_is_off(client, alice, admin_db, fake):
    enable(client, alice, admin_db, money=True)
    fake.replies = [say("You planned SECRET-TOTAL-123.")]
    ask(client, alice, "What do I spend?")
    ok(client.put("/api/copilot/settings", headers=alice.headers, json={"money": False}))
    fake.bodies.clear()
    ask(client, alice, "And visa?", conversation_id=_chat_id(client, alice))
    assert "SECRET-TOTAL-123" not in fake.everything_sent


def test_private_details_typed_into_a_message_stop_it(client, alice, admin_db, fake):
    enable(client, alice, admin_db)
    refused = client.post("/api/copilot/messages", headers=alice.headers,
                          json={"text": "My passport is K1234567, what next?"})
    detail = ok(refused, 409)["detail"]
    assert detail["code"] == "sensitive" and "K1234567" not in detail["cleaned"]
    assert not fake.bodies
    assert ok(client.get("/api/copilot/conversations", headers=alice.headers)) == []


# Who may use it ---------------------------------------------------------------------------


def test_nothing_is_sent_without_permission_consent_and_a_key(client, alice, admin_db, fake):
    send = lambda: client.post("/api/copilot/messages", headers=alice.headers, json={"text": "Hello"})  # noqa: E731
    assert ok(send(), 403)["detail"]["code"] == "ai_not_allowed"
    assert ok(client.put("/api/copilot/settings", headers=alice.headers, json={"enabled": True}), 403)
    admin_db.execute("update app.role set ai_enabled = true where user_id = %s", [alice.id])
    assert ok(send(), 403)["detail"]["code"] == "ai_consent_needed"
    enable(client, alice, admin_db)
    ok(client.put("/api/copilot/settings", headers=alice.headers, json={"enabled": False}))
    assert ok(send(), 403)["detail"]["code"] == "ai_consent_needed"
    assert not fake.bodies


def test_instant_answers_and_the_summary_work_without_the_ai(client, alice, no_key):
    programme = add_programme(client, alice, deadline=str(date.today() + timedelta(days=10)))
    status = ok(client.get("/api/copilot/status", headers=alice.headers))
    assert not status["configured"] and not status["allowed"]
    for kind in ("due", "missing", "budget", "visa"):
        chat = ok(client.post("/api/copilot/instant", headers=alice.headers, json={"kind": kind}), 201)
        answer = chat["messages"][-1]
        assert answer["kind"] == "instant" and answer["content"] and not answer["was_sent"]
    due = ok(client.post("/api/copilot/instant", headers=alice.headers, json={"kind": "due"}), 201)
    assert due["messages"][-1]["sources"][0]["to"] == f"/universities/{programme['id']}"
    summary = events(client.post("/api/copilot/summary", headers=alice.headers, json={}))[-1]["message"]
    assert summary["kind"] == "facts" and "Next 14 days" in summary["content"]


def test_the_free_limit_falls_back_to_the_second_model_then_says_so(client, alice, admin_db, fake):
    enable(client, alice, admin_db)
    fake.replies = [httpx.Response(429), say("From the small model.")]
    assert ask(client, alice, "Hello")[-1]["message"]["content"] == "From the small model."
    assert [b["model"] for b in fake.bodies] == ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]
    fake.replies = [httpx.Response(429), httpx.Response(429)]
    last = ask(client, alice, "Hello again")[-1]
    assert last["type"] == "error" and last["code"] == "ai_rate_limited"


def test_the_daily_limit_stops_requests(client, alice, admin_db, fake, app, monkeypatch):
    monkeypatch.setitem(app.state._state, "settings", app.state.settings.model_copy(update={"ai_daily_limit": 1}))
    enable(client, alice, admin_db)
    ask(client, alice, "Hello")
    blocked = client.post("/api/copilot/messages", headers=alice.headers, json={"text": "Again"})
    assert ok(blocked, 429)["detail"]["code"] == "ai_daily_limit"
    assert len(fake.bodies) == 1


# Cards ------------------------------------------------------------------------------------


def test_a_proposed_task_is_saved_only_on_add_and_only_once(client, alice, bob, admin_db, fake):
    programme = add_programme(client, alice)
    enable(client, alice, admin_db)
    fake.replies = [
        call(("propose_task", {"title": "Ask for my LOR", "date_words": "tomorrow", "category": "lor", "ref": "P1"}),
             # A date the user did not type is not taken.
             ("propose_task", {"title": "Other", "date_words": "2027-05-05"})),
        say("Two cards are waiting."),
    ]
    message = ask(client, alice, "Remind me tomorrow to ask for my LOR", timezone="Asia/Kolkata")[-1]["message"]
    first, second = message["proposals"]
    assert first["task"]["due_date"] and first["programme_id"] == programme["id"]
    assert second["task"]["due_date"] is None
    assert ok(client.get("/api/tasks", headers=alice.headers)) == []

    assert client.post(f"/api/copilot/proposals/{first['id']}/add", headers=bob.headers, json={}).status_code == 409
    # A card with no date cannot be added until one is picked, and stays open.
    ok(client.post(f"/api/copilot/proposals/{second['id']}/add", headers=alice.headers, json={}), 422)
    ok(client.post(f"/api/copilot/proposals/{first['id']}/add", headers=alice.headers, json={}))
    ok(client.post(f"/api/copilot/proposals/{first['id']}/add", headers=alice.headers, json={}), 409)
    saved = ok(client.get("/api/tasks", headers=alice.headers))
    assert [(t["title"], t["category"], t["programme_id"]) for t in saved] == [("Ask for my LOR", "lor", programme["id"])]
    ok(client.post(f"/api/copilot/proposals/{second['id']}/dismiss", headers=alice.headers))


def test_pasted_requirements_are_suggested_checked_and_added_as_unverified(client, alice, admin_db, fake):
    programme = add_programme(client, alice)
    enable(client, alice, admin_db)
    text = "Admission needs IELTS 6.5 or higher. Write to admissions@northfield.example for details."
    fake.replies = [call(("suggest_requirements", {"requirements": [
        {"kind": "test", "label": "IELTS 6.5", "min_value": 6.5, "test_name": "IELTS",
         "quote": "Admission needs IELTS 6.5 or higher."},
        {"kind": "other", "label": "Made up", "quote": "Two years of work are required."},
    ]}))]
    url = f"/api/copilot/programmes/{programme['id']}/suggestions"
    found = ok(client.post(url, headers=alice.headers, json={"text": text, "source_url": "https://northfield.example/a"}), 201)
    assert [p["requirement"]["label"] for p in found] == ["IELTS 6.5"]
    assert "admissions@" not in fake.everything_sent
    assert ok(client.get(f"/api/programmes/{programme['id']}", headers=alice.headers))["requirements"] == []

    ok(client.post(f"/api/copilot/proposals/{found[0]['id']}/add", headers=alice.headers, json={}))
    [saved] = ok(client.get(f"/api/programmes/{programme['id']}", headers=alice.headers))["requirements"]
    assert saved["source_kind"] == "ai" and saved["verified_on"] is None and saved["verdict"] != "met"
    assert saved["source_url"] == "https://northfield.example/a"

    long = client.post(url, headers=alice.headers, json={"text": "x" * 6001})
    assert ok(long, 422)["detail"]["code"] == "paste_too_long"


# Ownership --------------------------------------------------------------------------------


def test_another_user_cannot_read_or_delete_a_chat(client, alice, bob):
    chat = ok(client.post("/api/copilot/instant", headers=alice.headers, json={"kind": "due"}), 201)
    for response in (
        client.get(f"/api/copilot/conversations/{chat['id']}", headers=bob.headers),
        client.delete(f"/api/copilot/conversations/{chat['id']}", headers=bob.headers),
        client.post("/api/copilot/instant", headers=bob.headers, json={"kind": "due", "conversation_id": chat["id"]}),
    ):
        assert response.status_code == 404, response.text
    ok(client.delete("/api/copilot/conversations", headers=alice.headers), 204)
    assert ok(client.get("/api/copilot/conversations", headers=alice.headers)) == []


def test_chats_stay_in_their_country(client, alice):
    chat = ok(client.post("/api/copilot/instant", headers=alice.headers, json={"kind": "visa"}), 201)
    ok(client.patch("/api/me", headers=alice.headers, json={"country": "de"}))
    assert ok(client.get("/api/copilot/conversations", headers=alice.headers)) == []
    assert client.get(f"/api/copilot/conversations/{chat['id']}", headers=alice.headers).status_code == 404


# Money and new programmes -----------------------------------------------------------------


def test_money_questions_are_answered_from_finance(client, alice, admin_db, fake):
    add_programme(client, alice)
    ok(client.post("/api/copilot/instant", headers=alice.headers, json={"kind": "budget"}), 201)
    enable(client, alice, admin_db, money=True)
    fake.replies = [call(("get_money", {})), say("Here it is [F1].")]
    assert ask(client, alice, "Am I within budget for my fees?")[-1]["type"] == "done"
    assert "planned_total" in fake.everything_sent


def test_a_programme_card_takes_only_typed_facts_and_is_saved_on_yes(client, alice, bob, admin_db, fake):
    enable(client, alice, admin_db)
    fake.replies = [
        call(("propose_programme", {
            "university": "Lakeside University", "programme": "MS Computer Science", "country": "us",
            "intake_term": "fall", "intake_year": 2027, "deadline_words": "15 jan", "application_fee": 90,
            # Neither was typed, so neither is taken.
            "tuition": 52000, "website": "https://lakeside.example",
        })),
        say("A card is waiting."),
    ]
    [card] = ask(client, alice, "lakside uni ms cs fall 27 dedline 15 jan fee 90")[-1]["message"]["proposals"]
    found = card["programme"]
    assert (found["university_name"], found["intake_year"], found["deadline"]) == ("Lakeside University", 2027, "2027-01-15")
    assert found["fee_amount"] == "90" and found["tuition_amount"] is None and found["official_url"] is None
    assert ok(client.get("/api/programmes", headers=alice.headers))["programmes"] == []

    url = f"/api/copilot/proposals/{card['id']}/add"
    assert client.post(url, headers=bob.headers, json={}).status_code == 409
    added = ok(client.post(url, headers=alice.headers, json={"name": "MS in CS", "city": None}))
    ok(client.post(url, headers=alice.headers, json={}), 409)
    [saved] = ok(client.get("/api/programmes", headers=alice.headers))["programmes"]
    assert saved["id"] == added["programme_id"] and saved["name"] == "MS in CS" and saved["deadline"] == "2027-01-15"


def test_a_programme_in_the_other_country_makes_no_card(client, alice, admin_db, fake):
    enable(client, alice, admin_db)
    fake.replies = [
        call(("propose_programme", {"university": "Example Technical University", "country": "de"})),
        say("Switch to Germany first."),
    ]
    assert ask(client, alice, "add example tu")[-1]["message"]["proposals"] == []
