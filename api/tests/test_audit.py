"""The fixes and additions from the audit of 18 December 2026."""

import smtplib
from datetime import date, datetime, timedelta, timezone

import pytest

from app.services import reminders
from tests.test_planner import add_programme, add_task, ok
from tests.test_profile import pdf, upload


def get(client, account, path, **params):
    return ok(client.get(f"/api/{path}", headers=account.headers, params=params))


def tasks_titled(client, account, title):
    return [t for t in get(client, account, "tasks") if t["title"] == title]


def test_ticking_twice_does_not_repeat_a_task_twice_and_the_month_day_is_kept(client, alice):
    task = add_task(client, alice, title="Rent", due_date="2027-01-31", recurrence="monthly")
    for action in ("complete", "reopen", "complete"):
        ok(client.post(f"/api/tasks/{task['id']}/{action}", headers=alice.headers))
    assert sorted(t["due_date"] for t in tasks_titled(client, alice, "Rent")) == ["2027-01-31", "2027-02-28"]
    february = next(t for t in tasks_titled(client, alice, "Rent") if not t["done"])
    ok(client.post(f"/api/tasks/{february['id']}/complete", headers=alice.headers))
    assert "2027-03-31" in [t["due_date"] for t in tasks_titled(client, alice, "Rent")]


@pytest.mark.parametrize(
    "method,path,body",
    [
        ("post", "profile/tests", {"name": "IELTS", "score": "99"}),
        ("post", "profile/tests", {"name": "IELTS", "score": "banana"}),
        ("put", "profile/personal", {"date_of_birth": "2090-01-01"}),
        ("put", "profile/personal", {"passport_issue_date": "2020-01-02", "passport_expiry_date": "2019-01-01"}),
        ("put", "profile/personal", {"contact_email": "not-an-email"}),
        ("post", "programmes", {"university_name": "U", "country": "us", "name": "N",
                                "opens_on": "2027-05-01", "deadline": "2027-04-01"}),
        ("post", "programmes", {"university_name": "U", "country": "us", "name": "N",
                                "official_url": "javascript:alert(1)"}),
    ],
)
def test_impossible_values_are_refused(client, alice, method, path, body):
    response = getattr(client, method)(f"/api/{path}", headers=alice.headers, json=body)
    assert response.status_code == 422, response.text


def test_the_same_programme_and_the_same_file_are_not_added_twice(client, alice):
    add_programme(client, alice)
    again = client.post("/api/programmes", headers=alice.headers,
                        json={"university_name": "Test University", "country": "us", "name": "MS Computer Science",
                              "intake_term": "fall", "intake_year": 2027})
    assert again.status_code == 409 and again.json()["detail"]["code"] == "programme_exists"
    data = pdf(["Once"])
    ok(upload(client, alice, "sop", data), 201)
    twice = upload(client, alice, "sop", data)
    assert twice.status_code == 409 and twice.json()["detail"]["code"] == "duplicate_file"


def test_a_removed_programme_takes_its_unpaid_fee_and_can_be_restored(client, alice):
    programme = add_programme(client, alice, fee_amount="100", fee_currency="USD")

    def fees():
        return [e for e in get(client, alice, "finance/expenses", currency="USD")["expenses"]
                if e["category"] == "application_fee"]

    assert len(fees()) == 1
    ok(client.delete(f"/api/programmes/{programme['id']}", headers=alice.headers), 204)
    assert fees() == []
    [item] = get(client, alice, "bin")
    assert item["kind"] == "programme"
    ok(client.post(f"/api/bin/{item['id']}/restore", headers=alice.headers))
    assert get(client, alice, f"programmes/{programme['id']}")["name"] == programme["name"]
    assert len(fees()) == 1


def test_one_person_cannot_touch_anothers_bin(client, alice, bob):
    programme = add_programme(client, alice)
    ok(client.delete(f"/api/programmes/{programme['id']}", headers=alice.headers), 204)
    [item] = get(client, alice, "bin")
    assert get(client, bob, "bin") == []
    assert client.post(f"/api/bin/{item['id']}/restore", headers=bob.headers).status_code == 404


def test_the_admin_screen_is_only_for_the_admin(client, admin_db, alice, bob):
    assert client.get("/api/admin", headers=alice.headers).status_code == 404
    admin_db.execute("update app.role set role = 'admin' where user_id = %s", [alice.id])
    overview = get(client, alice, "admin")
    assert {alice.email, bob.email} <= {a["email"] for a in overview["accounts"]}
    wrong = client.request("DELETE", f"/api/admin/accounts/{bob.id}", headers=alice.headers,
                           json={"confirm_email": alice.email})
    assert wrong.status_code == 400
    refused = client.request("DELETE", f"/api/admin/accounts/{alice.id}", headers=bob.headers,
                             json={"confirm_email": alice.email})
    assert refused.status_code == 404


def test_calendar_and_expenses_download(client, alice):
    add_task(client, alice, title="Send, then check; done", due_date=str(date.today() + timedelta(days=2)))
    ics = client.get("/api/calendar.ics", headers=alice.headers)
    assert ics.headers["content-type"].startswith("text/calendar")
    assert "SUMMARY:Send\\, then check\\; done" in ics.text
    ok(client.post("/api/finance/expenses", headers=alice.headers, params={"currency": "USD"},
                   json={"title": "=1+1", "expense_date": "2027-01-01", "amount": "5", "currency": "USD"}), 201)
    csv = client.get("/api/finance/expenses.csv", headers=alice.headers, params={"currency": "USD"})
    assert csv.status_code == 200 and "'=1+1" in csv.text


def test_reminder_emails_go_once_and_are_retried_after_a_failure(client, database, settings, alice, monkeypatch):
    ok(client.patch("/api/me", headers=alice.headers, json={"email_reminders": True}))
    add_task(client, alice, title="Pay the fee", due_date=str(datetime.now(timezone.utc).date()), due_time="00:01",
             timezone="UTC", remind_minutes=0)
    sent, broken = [], [True]

    class Mail:
        def __init__(self, *args, **kwargs):
            if broken[0]:
                raise OSError("down")

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def starttls(self):
            pass

        def login(self, *args):
            pass

        def send_message(self, message):
            sent.append(message["To"])

    monkeypatch.setattr(smtplib, "SMTP", Mail)
    mail = settings.model_copy(update={"smtp_host": "mail.test", "smtp_from": "app@example.test"})
    reminders.send_due(database, mail)
    assert alice.email not in sent
    broken[0] = False
    reminders.send_due(database, mail)
    reminders.send_due(database, mail)
    assert sent.count(alice.email) == 1
