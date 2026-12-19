"""Expenses, conversion with stored rates, budgets and totals."""

import io
from datetime import date, timedelta
from decimal import Decimal

import httpx
import pytest
from PIL import Image

from app.schemas import Preferences
from app.services import finance
from app.services.rates import Frankfurter, RateTable, RateUnavailable

D = Decimal


class FakeFx:
    """Stands in for Frankfurter, so no test reaches the network."""

    def __init__(self):
        self.rates = {
            "USD": {"INR": D("84"), "EUR": D("0.9")},
            "EUR": {"INR": D("93.3333"), "USD": D("1.1111")},
            "INR": {"USD": D("0.0119"), "EUR": D("0.0107")},
        }
        self.down = False
        self.calls = []

    def fetch(self, base, day=None):
        self.calls.append((base, day))
        if self.down:
            raise RateUnavailable("down")
        return day or date(2026, 12, 12), dict(self.rates[base])


@pytest.fixture
def fx(app):
    real = app.state.fx
    fake = FakeFx()
    app.state.fx = fake
    yield fake
    # Other tests now reach the rate service through the same app, so it is put back.
    app.state.fx = real


def ok(response, status=200):
    assert response.status_code == status, response.text
    return response.json() if response.content else None


def expense(client, account, **extra):
    body = {"title": "GRE", "amount": "100", "currency": "USD", **extra}
    return ok(client.post("/api/finance/expenses", headers=account.headers, json=body), 201)


# Pure rules -------------------------------------------------------------------------------


def test_the_rate_service_answer_is_read_with_its_date(monkeypatch):
    asked = []

    def get(url, params, timeout):
        asked.append((url, params))
        rows = [{"date": "2026-12-16", "base": "USD", "quote": "INR", "rate": 92.03}]
        return httpx.Response(200, json=rows, request=httpx.Request("GET", url))

    monkeypatch.setattr(httpx, "get", get)
    fx = Frankfurter("https://rates.test/v2")
    assert fx.fetch("USD", date(2026, 12, 16)) == (date(2026, 12, 16), {"INR": D("92.03")})
    assert asked[0][0] == "https://rates.test/v2/rates" and asked[0][1]["date"] == "2026-12-16"


def test_recurring_costs_repeat_inside_the_window():
    row = {"expense_date": date(2027, 1, 31), "recurrence": "monthly", "recurrence_until": None}
    days = finance.occurrences(row, date(2027, 4, 30))
    assert days == [date(2027, 1, 31), date(2027, 2, 28), date(2027, 3, 31), date(2027, 4, 30)]
    assert finance.occurrences({**row, "recurrence_until": date(2027, 2, 28)}, date(2027, 9, 1)) == days[:2]


def test_the_horizon_is_the_end_of_the_first_semester_or_year():
    prefs = Preferences(intake={"us": {"term": "fall", "year": 2027}})
    assert finance.horizon_end(prefs, "us", "sem1") == ("sem1", date(2027, 12, 31))
    assert finance.horizon_end(prefs, "us", "year1") == ("year1", date(2028, 7, 31))
    assert finance.horizon_end(prefs, "de", "sem1") == ("all", None)


def test_rate_lookup_uses_the_nearest_earlier_day_and_inverts():
    table = RateTable([{"rate_date": date(2026, 12, 10), "base": "USD", "quote": "INR", "rate": D("80"), "source": "manual"},
                       {"rate_date": date(2026, 12, 12), "base": "USD", "quote": "INR", "rate": D("84"), "source": "frankfurter"}])
    assert table.get("USD", "INR", date(2026, 12, 11)).rate == D("80")
    assert table.get("USD", "INR").rate == D("84")
    assert table.get("USD", "INR", date(2026, 6, 1)) is None
    assert round(table.get("INR", "USD").rate, 6) == round(D(1) / 84, 6)
    assert table.get("EUR", "INR") is None


# Conversion -------------------------------------------------------------------------------


def test_nothing_is_converted_without_a_stored_rate(client, alice, fx):
    expense(client, alice)
    listed = ok(client.get("/api/finance/expenses?currency=INR", headers=alice.headers))
    assert listed["unconverted"] == 1 and listed["expenses"][0]["converted"]["amount"] is None
    refreshed = ok(client.post("/api/finance/rates/refresh", headers=alice.headers))
    assert refreshed["latest"] == "2026-12-12" and not refreshed["stale"]
    listed = ok(client.get("/api/finance/expenses?currency=INR", headers=alice.headers))
    one = listed["expenses"][0]["converted"]
    assert (one["amount"], one["rate"], one["rate_date"], one["source"]) == ("8400", "84", "2026-12-12", "frankfurter")
    same = ok(client.get("/api/finance/expenses?currency=USD", headers=alice.headers))
    assert same["expenses"][0]["converted"]["amount"] == "100"


def test_a_paid_expense_keeps_the_rate_it_was_paid_at(client, alice, fx):
    ok(client.post("/api/finance/rates/refresh", headers=alice.headers))
    paid = expense(client, alice, status="paid", expense_date="2026-12-10")
    fx.rates["USD"]["INR"] = D("90")
    ok(client.post("/api/finance/rates/refresh", headers=alice.headers))
    after = ok(client.get("/api/finance/expenses?currency=INR", headers=alice.headers))["expenses"][0]
    assert after["id"] == paid["id"] and after["converted"]["locked"] and after["converted"]["amount"] == "8400"
    later = expense(client, alice, title="Later")
    assert later["converted"]["amount"] == "9000" and not later["converted"]["locked"]
    ok(client.post(f"/api/finance/expenses/{later['id']}/pay", headers=alice.headers))
    unpaid = ok(client.patch(f"/api/finance/expenses/{paid['id']}", headers=alice.headers, json={"status": "planned"}))
    assert unpaid["converted"]["locked"] is False


def test_an_unreachable_rate_service_keeps_stored_rates(client, alice, fx):
    ok(client.post("/api/finance/rates/refresh", headers=alice.headers))
    fx.down = True
    again = ok(client.post("/api/finance/rates/refresh", headers=alice.headers))
    assert again["error"] and again["rates"]


def test_a_typed_rate_is_not_replaced_by_a_fetched_one(client, alice, fx):
    ok(client.put("/api/finance/rates", headers=alice.headers, json={"base": "USD", "quote": "INR", "rate": "70", "rate_date": "2026-12-12"}))
    result = ok(client.post("/api/finance/rates/refresh", headers=alice.headers))
    usd = next(r for r in result["rates"] if (r["base"], r["quote"]) == ("USD", "INR"))
    assert (usd["rate"], usd["source"]) == ("70", "manual")


# Totals -----------------------------------------------------------------------------------


def test_totals_flag_unknown_costs_and_compare_with_budgets(client, alice, fx):
    ok(client.post("/api/finance/rates/refresh", headers=alice.headers))
    expense(client, alice, title="GRE", amount="200", status="paid", stage="application")
    expense(client, alice, title="Fee", amount="100", status="planned", stage="application")
    expense(client, alice, title="Deposit", amount="500", stage="admission")
    expense(client, alice, title="Insurance", amount=None, stage="study", category="insurance")
    ok(client.put("/api/finance/budgets", headers=alice.headers, json={"scope": "stage", "scope_key": "application", "amount": "20000", "currency": "INR"}))
    ok(client.put("/api/finance/budgets", headers=alice.headers, json={"scope": "overall", "amount": "100000", "currency": "INR"}))
    s = ok(client.get("/api/finance/summary?currency=INR&horizon=all", headers=alice.headers))
    stages = {x["stage"]: x for x in s["stages"]}
    assert stages["application"]["paid"] == "16800" and stages["application"]["committed"] == "25200"
    assert stages["application"]["estimate"] == "25200" and stages["application"]["budget"] == "20000"
    assert s["total"] == "67200" and s["paid"] == "16800" and s["committed"] == "25200" and s["budget"] == "100000"
    assert [u["title"] for u in s["unknown"]] == ["Insurance"]
    codes = {i["code"] for i in s["insights"]}
    assert {"over_stage", "budget_used", "unknown", "biggest"} <= codes
    usd = ok(client.get("/api/finance/summary?currency=USD&horizon=all", headers=alice.headers))
    assert usd["total"] == "800"
    ok(client.put("/api/finance/budgets", headers=alice.headers, json={"scope": "stage", "scope_key": "application"}))
    assert ok(client.get("/api/finance/budgets", headers=alice.headers))["budgets"][0]["scope"] == "overall"


def test_recurring_costs_count_until_the_horizon(client, alice, fx):
    ok(client.post("/api/finance/rates/refresh", headers=alice.headers))
    ok(client.patch("/api/me", headers=alice.headers, json={"intake": {"us": {"term": "fall", "year": 2027}}}))
    expense(client, alice, title="Living", amount="1000", stage="study", expense_date="2027-08-15", recurrence="monthly")
    first = ok(client.get("/api/finance/summary?currency=USD&horizon=sem1&country=us", headers=alice.headers))
    assert first["horizon_end"] == "2027-12-31" and first["total"] == "5000"
    year = ok(client.get("/api/finance/summary?currency=USD&horizon=year1&country=us", headers=alice.headers))
    assert year["total"] == "12000"


def test_starter_costs_and_application_fees_are_added_once(client, alice, fx):
    assert ok(client.post("/api/finance/starter", headers=alice.headers, json={"country": "us"}), 201)["created"] > 5
    assert ok(client.post("/api/finance/starter", headers=alice.headers, json={"country": "us"}), 201)["created"] == 0
    programme = ok(client.post("/api/programmes", headers=alice.headers, json={
        "university_name": "U", "country": "us", "name": "MS", "deadline": str(date.today() + timedelta(days=20))}), 201)
    ok(client.patch(f"/api/applications/{programme['application_id']}", headers=alice.headers, json={"fee_amount": "90", "fee_currency": "USD"}))
    # The fee is logged as an expense by itself, once, and follows the application.
    listed = ok(client.get("/api/finance/expenses", headers=alice.headers))["expenses"]
    fees = [e for e in listed if e["category"] == "application_fee" and e["amount"] == "90"]
    assert len(fees) == 1 and fees[0]["status"] == "planned" and fees[0]["university"] == "U"
    fee = fees[0]
    # Editing the expense changes the application's fee, and the reverse.
    ok(client.patch(f"/api/finance/expenses/{fee['id']}", headers=alice.headers, json={"amount": "95"}))
    assert ok(client.get(f"/api/programmes/{programme['id']}", headers=alice.headers))["fee_amount"] == "95"
    ok(client.patch(f"/api/applications/{programme['application_id']}", headers=alice.headers, json={"fee_amount": "100"}))
    listed = ok(client.get("/api/finance/expenses", headers=alice.headers))["expenses"]
    assert [e["amount"] for e in listed if e["category"] == "application_fee"] == ["100"]
    calendar = ok(client.get("/api/calendar", headers=alice.headers, params={"start": str(date.today()), "end": str(date.today() + timedelta(days=30))}))
    assert any(i["kind"] == "expense" for i in calendar)


def test_programme_costs_add_tuition_fees_and_living(client, alice, fx):
    ok(client.post("/api/finance/rates/refresh", headers=alice.headers))
    cheap = ok(client.post("/api/programmes", headers=alice.headers, json={
        "university_name": "A", "country": "us", "name": "Cheap", "duration_months": 24,
        "tuition_amount": "10000", "tuition_currency": "USD"}), 201)
    ok(client.post("/api/programmes", headers=alice.headers, json={"university_name": "B", "country": "us", "name": "Unknown"}), 201)
    ok(client.patch(f"/api/applications/{cheap['application_id']}", headers=alice.headers, json={"fee_amount": "100", "fee_currency": "USD"}))
    costs = ok(client.get("/api/finance/programmes?currency=USD&living_monthly=1000", headers=alice.headers))
    first, last = costs["programmes"][0], costs["programmes"][-1]
    assert first["name"] == "Cheap" and first["total"] == "44100" and first["living"] == "24000"
    assert last["name"] == "Unknown" and "tuition" in last["missing"]


# Privacy and receipts ---------------------------------------------------------------------


def test_expenses_are_private(client, alice, bob, fx):
    mine = expense(client, alice)
    assert ok(client.get("/api/finance/expenses", headers=bob.headers))["expenses"] == []
    assert client.patch(f"/api/finance/expenses/{mine['id']}", headers=bob.headers, json={"title": "x"}).status_code == 404
    assert client.delete(f"/api/finance/expenses/{mine['id']}", headers=bob.headers).status_code == 404


def test_a_receipt_attaches_to_an_expense_and_survives_its_deletion(client, alice, bob, fx):
    mine = expense(client, alice)
    image = io.BytesIO()
    Image.new("RGB", (40, 40), "white").save(image, "PNG")
    send = lambda who, slot: client.post("/api/documents", headers=who.headers, data={"slot": slot},
                                         files={"file": ("receipt.png", image.getvalue(), "image/png")})
    assert send(bob, f"receipt:{mine['id']}").status_code == 404
    done = ok(send(alice, f"receipt:{mine['id']}"), 201)
    assert [d["slot"] for d in done["documents"]] == [f"receipt:{mine['id']}"]
    ok(client.delete(f"/api/finance/expenses/{mine['id']}", headers=alice.headers), 204)
    after = ok(client.get("/api/profile", headers=alice.headers))
    assert [d["slot"] for d in after["documents"]] == ["other"]


def test_months_without_costs_are_zero_not_skipped(client, alice, fx):
    ok(client.post("/api/finance/rates/refresh", headers=alice.headers))
    expense(client, alice, title="Early", expense_date="2026-11-10")
    expense(client, alice, title="Late", expense_date="2027-02-10")
    s = ok(client.get("/api/finance/summary?currency=USD&horizon=all", headers=alice.headers))
    assert [m["month"] for m in s["months"]] == ["2026-11", "2026-12", "2027-01", "2027-02"]
    assert s["months"][1]["paid"] == "0" and s["months"][1]["upcoming"] == "0"
