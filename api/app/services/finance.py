"""Expenses, budgets and totals. All arithmetic is deterministic and uses stored rates; a cost with
no amount is flagged, never counted as zero, and nothing is converted without a stored rate."""

import calendar
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID

from psycopg.types.json import Jsonb

from .. import clock
from ..db import Conn
from ..errors import api_error
from ..schemas import Preferences, MeUpdate
from ..schemas_finance import (
    BudgetIn, BudgetList, BudgetOut, CategoryRow, Converted, DEFAULT_STAGE, ExpenseIn, ExpenseList,
    ExpenseOut, Imported, Insight, MonthRow, Payment, ProgrammeCost, ProgrammeCosts, RateList,
    RateOut, ScopeRow, StageRow, STAGES, FinanceSummary, Unknown,
)
from .. import countries
from ..countries import INTAKE_MONTH
from ..schemas_planner import CostEstimate, CostLine
from . import fees
from . import bin as bin_
from . import profile as profile_service
from . import rates
from .profile import insert_row, update_row
from .rates import Frankfurter, RateTable, RateUnavailable

TWO = Decimal("0.01")
STEP = {"monthly": 1, "quarterly": 3, "yearly": 12}
STAGE_LABEL = {
    "application": "Application", "admission": "Admission", "visa": "Visa & prep",
    "relocation": "Relocation", "study": "During study",
}
COUNTED = ("paid", "due", "planned")
_missing = api_error(404, "expense_not_found", "That expense no longer exists.")

# Costs worth listing for a country, with no amount: the official page has the current figure.
STARTER: dict[str, list[tuple[str, str, str, str | None]]] = {
    "us": [
        ("GRE General Test fee", "test", "application", None),
        ("English test fee (TOEFL or IELTS)", "test", "application", None),
        ("Score reports", "test", "application", None),
        ("Transcript evaluation", "documents", "application", None),
        ("Enrollment deposit", "deposit", "admission", None),
        ("SEVIS I-901 fee", "visa_fee", "visa", None),
        ("Visa application fee (F-1)", "visa_fee", "visa", None),
        ("Health insurance", "insurance", "study", None),
        ("Flight", "flight", "relocation", None),
        ("Housing deposit", "housing", "relocation", None),
        ("Living costs", "living", "study", "monthly"),
    ],
    "de": [
        ("uni-assist application fee", "application_fee", "application", None),
        ("APS certificate fee", "documents", "application", None),
        ("Language test fee", "test", "application", None),
        ("Blocked account (Sperrkonto)", "blocked_account", "visa", None),
        ("National visa fee", "visa_fee", "visa", None),
        ("Health insurance", "insurance", "visa", "monthly"),
        ("Flight", "flight", "relocation", None),
        ("Housing deposit", "housing", "relocation", None),
        ("Semester contribution", "tuition", "study", None),
        ("Living costs", "living", "study", "monthly"),
    ],
}


def money(value: Decimal) -> Decimal:
    return value.quantize(TWO, ROUND_HALF_UP)


def add_months(day: date, months: int) -> date:
    index = day.month - 1 + months
    year, month = day.year + index // 12, index % 12 + 1
    return date(year, month, min(day.day, calendar.monthrange(year, month)[1]))


def occurrences(row: dict, until: date) -> list[date]:
    """The expense's own date, and for a recurring one each repeat up to `until`."""
    days = [row["expense_date"]]
    step = STEP.get(row["recurrence"])
    if not step:
        return days
    cap = min(until, row["recurrence_until"] or until)
    for n in range(1, 241):
        following = add_months(row["expense_date"], step * n)
        if following > cap:
            break
        days.append(following)
    return days


def horizon_end(prefs: Preferences, country: str | None, horizon: str) -> tuple[str, date | None]:
    """The date the totals run to: the end of the first semester or year of the chosen intake."""
    intake = prefs.intake.get(country or prefs.country)
    if horizon == "all" or not intake:
        return "all", None
    start = date(intake.year, INTAKE_MONTH[intake.term], 1)
    months = 5 if horizon == "sem1" else 12
    return horizon, add_months(start, months) - timedelta(days=1)


# Conversion ---------------------------------------------------------------------------------


def _convert(
    amount: Decimal | None, base: str, to: str, table: RateTable, on: date | None, locked: dict | None
) -> Converted:
    if amount is None:
        return Converted(amount=None, rate=None, rate_date=None, source=None, locked=False)
    if base == to:
        return Converted(amount=amount, rate=Decimal(1), rate_date=None, source=None, locked=False)
    if locked and to in locked:
        rate = Decimal(locked[to]["rate"])
        return Converted(
            amount=money(amount * rate), rate=rate, rate_date=date.fromisoformat(locked[to]["date"]),
            source=locked[to]["source"], locked=True,
        )
    found = table.get(base, to, on) or table.get(base, to, None)
    if not found:
        return Converted(amount=None, rate=None, rate_date=None, source=None, locked=False)
    return Converted(
        amount=money(amount * found.rate), rate=found.rate, rate_date=found.date,
        source=found.source, locked=False,
    )


def convert_row(row: dict, to: str, table: RateTable) -> Converted:
    paid = row["status"] == "paid"
    return _convert(
        row["amount"], row["currency"], to, table, row["expense_date"] if paid else None,
        row["locked_rates"] if paid else None,
    )


def lock_rates(conn: Conn, user_id: UUID, fx: Frankfurter, row: dict) -> None:
    """Fix the rates of a paid expense to those of its payment date."""
    day = min(row["expense_date"], clock.today())
    table = RateTable.load(conn, user_id)
    others = [c for c in rates.CURRENCIES if c != row["currency"]]
    if any(table.get(row["currency"], q, day) is None for q in others):
        try:
            rates.fetch_on(conn, user_id, fx, row["currency"], day)
        except RateUnavailable:
            pass
        table = RateTable.load(conn, user_id)
    locked = {}
    for quote in others:
        found = table.get(row["currency"], quote, day)
        if found and found.date:
            locked[quote] = {"rate": str(found.rate), "date": found.date.isoformat(), "source": found.source}
    conn.execute(
        "update app.expense set locked_rates = %s where id = %s and user_id = %s",
        [Jsonb(locked) if locked else None, row["id"], user_id],
    )


# Expenses -----------------------------------------------------------------------------------

_SELECT = (
    "select e.*, u.name as university from app.expense e "
    "left join app.university u on u.id = e.university_id where e.user_id = %s"
)


def _rows(conn: Conn, user_id: UUID) -> list[dict]:
    return conn.execute(_SELECT + " order by e.expense_date, e.created_at", [user_id]).fetchall()


def _out(row: dict, to: str, table: RateTable) -> ExpenseOut:
    return ExpenseOut(
        **{k: row[k] for k in ExpenseOut.model_fields if k in row and k != "converted"},
        converted=convert_row(row, to, table),
    )


def list_expenses(conn: Conn, user_id: UUID, to: str, country: str | None = None) -> ExpenseList:
    table = RateTable.load(conn, user_id)
    out = [_out(r, to, table) for r in _rows(conn, user_id) if _country_ok(r, country)]
    return ExpenseList(
        currency=to, expenses=out,
        unconverted=sum(1 for e in out if e.amount is not None and e.converted.amount is None),
    )


def get_expense(conn: Conn, user_id: UUID, expense_id: UUID, to: str) -> ExpenseOut:
    row = conn.execute(_SELECT + " and e.id = %s", [user_id, expense_id]).fetchone()
    if not row:
        raise _missing
    return _out(row, to, RateTable.load(conn, user_id))


def _check_links(conn: Conn, user_id: UUID, data: ExpenseIn) -> None:
    for table, value in (("university", data.university_id), ("application", data.application_id)):
        if value and not conn.execute(
            f"select 1 from app.{table} where id = %s and user_id = %s", [value, user_id]
        ).fetchone():
            raise api_error(404, f"{table}_not_found", "That link no longer exists.")


_FIELDS = (
    "title", "category", "stage", "amount", "currency", "expense_date", "status", "notes",
    "recurrence", "recurrence_until", "country", "university_id", "application_id",
)
_REQUIRED = ("title", "category", "stage", "currency", "expense_date", "status", "recurrence")


def _check_repeat(start: date | None, recurrence: str | None, until: date | None) -> None:
    if start and until and recurrence not in (None, "none") and until < start:
        raise api_error(422, "bad_recurrence", "Repeat until cannot be before the expense's date.")


def _check_country(conn: Conn, user_id: UUID, data: ExpenseIn) -> None:
    from . import account

    countries.require(data.country, account.active_country(conn, user_id), "add this expense")


def create_expense(conn: Conn, user_id: UUID, data: ExpenseIn, fx: Frankfurter, sync: bool = True) -> UUID:
    if not data.title:
        raise api_error(422, "expense_incomplete", "Give the expense a title.")
    _check_links(conn, user_id, data)
    _check_country(conn, user_id, data)
    _check_repeat(data.expense_date, data.recurrence, data.recurrence_until)
    values = {f: getattr(data, f) for f in _FIELDS if getattr(data, f) is not None}
    values.setdefault("category", "other")
    values.setdefault("stage", DEFAULT_STAGE[values["category"]])
    row = insert_row(conn, "expense", {"user_id": user_id, **values})
    if row["status"] == "paid":
        lock_rates(conn, user_id, fx, row)
    if sync:
        fees.pull(conn, user_id, row)
    return row["id"]


def update_expense(
    conn: Conn, user_id: UUID, expense_id: UUID, data: ExpenseIn, fx: Frankfurter, sync: bool = True
) -> None:
    current = conn.execute(
        "select * from app.expense where id = %s and user_id = %s", [expense_id, user_id]
    ).fetchone()
    if not current:
        raise _missing
    _check_links(conn, user_id, data)
    _check_country(conn, user_id, data)
    values = {}
    for f in _FIELDS:
        if f in data.model_fields_set:
            value = getattr(data, f)
            if value is None and f in _REQUIRED:
                raise api_error(422, "expense_incomplete", f"{f.replace('_', ' ').capitalize()} cannot be empty.")
            values[f] = value
    after = {**current, **values}
    _check_repeat(after["expense_date"], after["recurrence"], after["recurrence_until"])
    update_row(conn, "expense", expense_id, user_id, values)
    row = conn.execute("select * from app.expense where id = %s", [expense_id]).fetchone()
    if row["status"] != "paid":
        if row["locked_rates"]:
            conn.execute("update app.expense set locked_rates = null where id = %s", [expense_id])
    elif row["status"] != current["status"] or any(
        row[k] != current[k] for k in ("amount", "currency", "expense_date")
    ):
        lock_rates(conn, user_id, fx, row)
    if sync:
        fees.pull(conn, user_id, row)


def delete_expense(conn: Conn, user_id: UUID, expense_id: UUID) -> None:
    bin_.keep_expense(conn, user_id, expense_id)
    gone = conn.execute(
        "delete from app.expense where id = %s and user_id = %s returning *", [expense_id, user_id]
    ).fetchone()
    if not gone:
        raise _missing
    if gone["category"] == "application_fee" and gone["status"] == "paid" and gone["application_id"]:
        conn.execute(
            "update app.application set fee_status = 'unpaid', fee_paid_on = null "
            "where id = %s and user_id = %s and fee_status = 'paid'", [gone["application_id"], user_id])
    # The receipt files stay, under "other".
    profile_service._release_documents(conn, user_id, f"receipt:{expense_id}")


def add_starter(conn: Conn, user_id: UUID, country: str) -> Imported:
    from . import account

    countries.require(country, account.active_country(conn, user_id), "add these costs")
    have = {
        r["title"].lower()
        for r in conn.execute(
            "select title from app.expense where user_id = %s and country = %s", [user_id, country]
        ).fetchall()
    }
    currency = "USD" if country == "us" else "EUR"
    created = 0
    for title, category, stage, recurrence in STARTER[country]:
        if title.lower() in have:
            continue
        insert_row(conn, "expense", {
            "user_id": user_id, "title": title, "category": category, "stage": stage,
            "currency": currency, "country": country, "recurrence": recurrence or "none",
            "notes": "Amount not entered yet. Check the official page for the current figure.",
        })
        created += 1
    return Imported(created=created)


# Summary ------------------------------------------------------------------------------------


def _items(rows: list[dict], to: str, table: RateTable, until: date, country: str | None) -> list[dict]:
    """Every dated cost, repeats included, with its converted amount."""
    items = []
    for row in rows:
        if country and row["country"] not in (country, None):
            continue
        for index, day in enumerate(occurrences(row, until)):
            if day > until:
                continue
            status = row["status"] if index == 0 else ("estimated" if row["status"] == "estimated" else "planned")
            if index == 0:
                converted = convert_row(row, to, table).amount
            else:
                converted = _convert(row["amount"], row["currency"], to, table, None, None).amount
            items.append({"row": row, "date": day, "status": status, "converted": converted,
                          "known": row["amount"] is not None})
    return items


def _sum(items: list[dict]) -> Decimal:
    return money(sum((i["converted"] for i in items if i["converted"] is not None), Decimal(0)))


def _budget_amount(budget: dict, to: str, table: RateTable) -> Decimal | None:
    return _convert(budget["amount"], budget["currency"], to, table, None, None).amount


def _overall(prefs: Preferences, to: str, table: RateTable) -> Decimal | None:
    """The one overall budget, kept in the preferences."""
    if not prefs.budget_amount:
        return None
    return _convert(Decimal(prefs.budget_amount), prefs.budget_currency, to, table, None, None).amount


def _country_ok(row: dict, country: str | None) -> bool:
    return not country or row["country"] in (country, None)


def summary(
    conn: Conn, user_id: UUID, prefs: Preferences, to: str, horizon: str, country: str | None,
    today: date,
) -> FinanceSummary:
    table = RateTable.load(conn, user_id)
    rows = _rows(conn, user_id)
    effective, end = horizon_end(prefs, country, horizon)
    items = _items(rows, to, table, end or add_months(today, 24), country)
    budgets = conn.execute("select * from app.budget where user_id = %s", [user_id]).fetchall()

    unconverted = sum(1 for i in items if i["known"] and i["converted"] is None)

    stages = []
    for stage in STAGES:
        mine = [i for i in items if i["row"]["stage"] == stage]
        budget = next((b for b in budgets if b["scope"] == "stage" and b["scope_key"] == stage), None)
        stages.append(StageRow(
            stage=stage, paid=_sum([i for i in mine if i["status"] == "paid"]),
            committed=_sum([i for i in mine if i["status"] in COUNTED]), estimate=_sum(mine),
            budget=_budget_amount(budget, to, table) if budget else None,
            count=len({i["row"]["id"] for i in mine}),
        ))

    by_category: dict[str, Decimal] = {}
    for i in items:
        if i["converted"] is not None:
            key = i["row"]["category"]
            by_category[key] = by_category.get(key, Decimal(0)) + i["converted"]
    categories = [
        CategoryRow(category=k, total=money(v))
        for k, v in sorted(by_category.items(), key=lambda kv: -kv[1]) if v
    ]

    months: dict[str, list[Decimal]] = {}
    for i in items:
        if i["converted"] is None:
            continue
        bucket = months.setdefault(f"{i['date']:%Y-%m}", [Decimal(0), Decimal(0)])
        bucket[0 if i["status"] == "paid" else 1] += i["converted"]
    # A month with nothing in it is part of the picture, so the gaps are filled with zero.
    if months:
        day, last = date.fromisoformat(f"{min(months)}-01"), max(months)
        while f"{day:%Y-%m}" < last:
            day = add_months(day, 1)
            months.setdefault(f"{day:%Y-%m}", [Decimal(0), Decimal(0)])
    months_out = [
        MonthRow(month=k, paid=money(v[0]), upcoming=money(v[1])) for k, v in sorted(months.items())
    ][-24:]

    unknown = [
        Unknown(key=f"expense:{r['id']}", title=r["title"], stage=r["stage"], expense_id=r["id"],
                detail=f"{STAGE_LABEL[r['stage']]} · amount not entered")
        for r in rows if r["amount"] is None and r["status"] != "paid" and _country_ok(r, country)
    ]
    for p in conn.execute(
        "select p.id, p.name, u.name as university from app.programme p "
        "join app.university u on u.id = p.university_id join app.application a on a.programme_id = p.id "
        "where p.user_id = %s and p.accepted and p.tuition_amount is null and a.status <> 'archived' "
        "and (%s::text is null or u.country = %s)", [user_id, country, country],
    ).fetchall():
        unknown.append(Unknown(key=f"programme:{p['id']}", title=f"Tuition: {p['name']}", stage="study",
                               programme_id=p["id"], detail=f"{p['university']} · tuition not entered"))

    upcoming = [
        Payment(
            id=r["id"], title=r["title"], date=r["expense_date"], status=r["status"], amount=r["amount"],
            currency=r["currency"], converted=convert_row(r, to, table).amount,
            overdue=r["expense_date"] < today,
        )
        for r in rows if r["status"] in ("due", "planned") and _country_ok(r, country)
    ]
    upcoming.sort(key=lambda p: p.date)

    total = _sum(items)
    budget = _overall(prefs, to, table)
    from_prefs = budget is not None

    names = {
        u["id"]: u["name"]
        for u in conn.execute("select id, name from app.university where user_id = %s", [user_id]).fetchall()
    }
    names_in_scope = {
        str(u["id"]) for u in conn.execute(
            "select id from app.university where user_id = %s and (%s::text is null or country = %s)",
            [user_id, country, country],
        ).fetchall()
    }
    scopes = []
    for b in budgets:
        if country and b["scope"] == "country" and b["scope_key"] != country:
            continue
        if b["scope"] == "university" and str(b["scope_key"]) not in names_in_scope:
            continue
        if b["scope"] == "country":
            mine = [i for i in items if i["row"]["country"] == b["scope_key"]]
        elif b["scope"] == "university":
            mine = [i for i in items if str(i["row"]["university_id"]) == b["scope_key"]]
        else:
            continue
        scopes.append(ScopeRow(scope=b["scope"], scope_key=b["scope_key"],
                               label=_label(b["scope"], b["scope_key"], names),
                               estimate=_sum(mine), budget=_budget_amount(b, to, table)))

    return FinanceSummary(
        currency=to, horizon=effective, horizon_end=end, country=country, total=total,
        paid=_sum([i for i in items if i["status"] == "paid"]),
        committed=_sum([i for i in items if i["status"] in COUNTED]), budget=budget,
        budget_from_preferences=from_prefs, stages=stages, categories=categories, months=months_out,
        unknown=unknown, upcoming=upcoming[:8], scopes=scopes,
        insights=_insights(stages, total, budget, categories, unknown, upcoming, unconverted, bool(rows)),
        unconverted=unconverted, rates_stale=rates.is_stale(conn, user_id), rates_date=table.latest_date(),
    )


def _insights(stages, total, budget, categories, unknown, upcoming, unconverted, any_rows) -> list[Insight]:
    if not any_rows:
        return [Insight(key="empty", tone="neutral", code="empty")]
    out: list[Insight] = []
    for s in stages:
        if s.budget is not None and s.estimate > s.budget:
            out.append(Insight(key=f"over:{s.stage}", tone="danger", code="over_stage", stage=s.stage,
                               amount=money(s.estimate - s.budget)))
    if budget:
        if total > budget:
            out.append(Insight(key="over-total", tone="danger", code="over_total", amount=money(total - budget)))
        else:
            tone = "good" if total < budget * Decimal("0.85") else "warning"
            out.append(Insight(key="used", tone=tone, code="budget_used", percent=int(total * 100 / budget)))
    else:
        out.append(Insight(key="no-budget", tone="neutral", code="no_budget"))
    late = [p for p in upcoming if p.overdue]
    if late:
        out.append(Insight(key="overdue", tone="danger", code="overdue", count=len(late),
                           amount=money(sum((p.converted or Decimal(0) for p in late), Decimal(0)))))
    if unknown:
        out.append(Insight(key="unknown", tone="warning", code="unknown", count=len(unknown)))
    if unconverted:
        out.append(Insight(key="rates", tone="warning", code="rates_missing", count=unconverted))
    if categories and total:
        top = categories[0]
        out.append(Insight(key="biggest", tone="neutral", code="biggest", category=top.category,
                           percent=int(top.total * 100 / total)))
    return out


# Budgets ------------------------------------------------------------------------------------


def _label(scope: str, key: str, names: dict) -> str:
    if scope == "overall":
        return "Overall"
    if scope == "stage":
        return STAGE_LABEL.get(key, key)
    if scope == "country":
        return "United States" if key == "us" else "Germany"
    try:
        return names.get(UUID(key), "University")
    except ValueError:
        return "University"


def list_budgets(conn: Conn, user_id: UUID, to: str, country: str | None = None) -> BudgetList:
    table = RateTable.load(conn, user_id)
    items = _items(_rows(conn, user_id), to, table, add_months(clock.today(), 24), country)
    names = {
        u["id"]: u["name"]
        for u in conn.execute("select id, name from app.university where user_id = %s", [user_id]).fetchall()
    }
    uni_ids = {
        str(u["id"]) for u in conn.execute(
            "select id from app.university where user_id = %s and (%s::text is null or country = %s)",
            [user_id, country, country],
        ).fetchall()
    }
    out = []
    stored = conn.execute("select preferences from app.user_profile where user_id = %s", [user_id]).fetchone()
    prefs = Preferences.model_validate(stored["preferences"])
    if prefs.budget_amount:
        # Listed with the others; its id is the account's own, as there is only one.
        out.append(BudgetOut(
            id=user_id, scope="overall", scope_key="", label="Overall", amount=Decimal(prefs.budget_amount),
            currency=prefs.budget_currency, converted=_overall(prefs, to, table), estimate=_sum(items),
        ))
    for b in conn.execute(
        "select * from app.budget where user_id = %s order by scope, created_at", [user_id]
    ).fetchall():
        key = b["scope_key"]
        # A budget for the other country, or for one of its universities, is not shown.
        if country and b["scope"] == "country" and key != country:
            continue
        if country and b["scope"] == "university" and key not in uni_ids:
            continue
        mine = {
            "stage": [i for i in items if i["row"]["stage"] == key],
            "country": [i for i in items if i["row"]["country"] == key],
            "university": [i for i in items if str(i["row"]["university_id"]) == key],
        }[b["scope"]]
        out.append(BudgetOut(
            id=b["id"], scope=b["scope"], scope_key=key, label=_label(b["scope"], key, names),
            amount=b["amount"], currency=b["currency"], converted=_budget_amount(b, to, table),
            estimate=_sum(mine),
        ))
    return BudgetList(currency=to, budgets=out)


def save_budget(conn: Conn, user_id: UUID, data: BudgetIn) -> None:
    key = data.scope_key or ""
    if data.scope == "overall":
        from . import account

        account.update_me(conn, user_id, MeUpdate(
            budget_amount=None if data.amount is None else int(round(data.amount)),
            budget_currency=data.currency,
        ))
        return
    elif data.scope == "stage" and key not in STAGES:
        raise api_error(422, "bad_budget", "Choose one of the stages.")
    elif data.scope == "country":
        from . import account

        if key not in ("us", "de"):
            raise api_error(422, "bad_budget", "Choose a country.")
        countries.require(key, account.active_country(conn, user_id), "set this budget")
    elif data.scope == "university" and not conn.execute(
        "select 1 from app.university where id::text = %s and user_id = %s", [key, user_id]
    ).fetchone():
        raise api_error(404, "university_not_found", "That university no longer exists.")
    if data.amount is None:
        conn.execute(
            "delete from app.budget where user_id = %s and scope = %s and scope_key = %s",
            [user_id, data.scope, key],
        )
        return
    conn.execute(
        "insert into app.budget (user_id, scope, scope_key, amount, currency) values (%s, %s, %s, %s, %s) "
        "on conflict (user_id, scope, scope_key) do update "
        "set amount = excluded.amount, currency = excluded.currency",
        [user_id, data.scope, key, data.amount, data.currency],
    )


def delete_budget(conn: Conn, user_id: UUID, budget_id: UUID) -> None:
    if budget_id == user_id:
        from . import account

        account.update_me(conn, user_id, MeUpdate(budget_amount=None))
    elif not conn.execute(
        "delete from app.budget where id = %s and user_id = %s returning id", [budget_id, user_id]
    ).fetchone():
        raise api_error(404, "budget_not_found", "That budget no longer exists.")


# Rates --------------------------------------------------------------------------------------


def list_rates(conn: Conn, user_id: UUID, error: str | None = None) -> RateList:
    table = RateTable.load(conn, user_id)
    out = []
    for base, quote in (("USD", "INR"), ("EUR", "INR"), ("EUR", "USD"), ("INR", "USD"), ("INR", "EUR"), ("USD", "EUR")):
        found = table.get(base, quote)
        if found:
            out.append(RateOut(base=base, quote=quote, rate=found.rate, rate_date=found.date, source=found.source))
    return RateList(rates=out, stale=rates.is_stale(conn, user_id), latest=table.latest_date(), error=error)


def save_manual_rate(conn: Conn, user_id: UUID, base: str, quote: str, rate: Decimal, day: date) -> None:
    if base == quote:
        raise api_error(422, "bad_rate", "Choose two different currencies.")
    rates.save(conn, user_id, day, base, {quote: rate}, "manual")


# One cost estimate, shared by the programme page and the Programmes tab ----------------------

def _to_programme_currency(p: dict, to: str, table: RateTable) -> Decimal | None:
    """The saved monthly living cost, in the answer's currency (it is entered in the programme's)."""
    if p["living_cost_monthly"] is None:
        return None
    return _convert(p["living_cost_monthly"], p["tuition_currency"], to, table, None, None).amount


_MONTHS = {"month": Decimal(1), "semester": Decimal(6), "year": Decimal(12)}


def _share(amount: Decimal, period: str, months: int | None) -> Decimal | None:
    """What an amount charged per `period` comes to over the whole programme."""
    if period == "total":
        return amount
    if not months:
        return None
    return amount * Decimal(months) / _MONTHS[period]


def cost_estimate(
    conn: Conn, user_id: UUID, p: dict, funding: list[dict], prefs: Preferences,
    to: str | None = None, living_monthly: Decimal | None = None,
) -> CostEstimate:
    """Everything the programme is expected to cost, in its own currency, from the figures entered.

    A figure that is missing or cannot be converted is listed under `missing` and never guessed.
    """
    to = to or p["tuition_currency"]
    table = RateTable.load(conn, user_id)
    months = p["duration_months"]
    missing: list[str] = []
    lines: list[CostLine] = []

    def line(key: str, label: str, amount: Decimal | None, note: str | None = None) -> None:
        lines.append(CostLine(key=key, label=label, amount=None if amount is None else money(amount), note=note))

    tuition = None
    if p["tuition_amount"] is None:
        missing.append("tuition")
    else:
        tuition = _share(p["tuition_amount"], p["tuition_period"], months)
        if tuition is None:
            missing.append("duration")
        else:
            tuition = _convert(tuition, p["tuition_currency"], to, table, None, None).amount
            if tuition is None:
                missing.append("exchange rate")
    line("tuition", "Tuition", tuition)

    if p["semester_contribution"] is not None:
        semesters = Decimal(months) / 6 if months else None
        if semesters is None:
            missing.append("duration")
        contribution = None if semesters is None else _convert(
            p["semester_contribution"] * semesters, p["tuition_currency"], to, table, None, None).amount
        line("contribution", "Semester contribution", contribution, f"{p['semester_contribution']:,.0f} per semester")
    elif p["country"] == "de":
        missing.append("semester contribution")

    living = None
    # A figure typed to try out overrides the saved one for this answer only.
    monthly = living_monthly if living_monthly is not None else _to_programme_currency(p, to, table)
    if monthly is None:
        missing.append("living costs")
    elif months:
        living = monthly * months
    else:
        missing.append("duration")
    line("living", "Living costs", living, f"{months} months" if months and living is not None else None)

    fee = None
    if p["fee_status"] == "waived":
        fee = Decimal(0)
    elif p["fee_amount"] is not None:
        fee = _convert(p["fee_amount"], p["fee_currency"], to, table, None, None).amount
        if fee is None:
            missing.append("exchange rate")
    else:
        missing.append("application fee")
    line("fee", "Application fee", fee, "Waived" if p["fee_status"] == "waived" else None)

    total = money(sum((x.amount for x in lines if x.amount is not None), Decimal(0)))
    awarded = Decimal(0)
    for f in funding:
        if f["status"] != "awarded" or f["amount"] is None:
            continue
        whole = _share(f["amount"], f["period"], months)
        converted = None if whole is None else _convert(whole, f["currency"], to, table, None, None).amount
        if converted is None:
            missing.append("exchange rate" if whole is not None else "duration")
        else:
            awarded += converted
    awarded = money(awarded)
    net = money(total - awarded)

    budget = _overall(prefs, to, table)
    missing = list(dict.fromkeys(missing))
    within = None
    if budget is not None:
        within = False if net > budget else (None if missing else True)
    return CostEstimate(
        currency=to, lines=lines, total=total, funding=awarded, net=net, missing=missing,
        funds_proof=(
            None if p["funds_proof_amount"] is None
            else _convert(p["funds_proof_amount"], p["tuition_currency"], to, table, None, None).amount
        ),
        budget=budget, within_budget=within,
        budget_gap=money(net - budget) if budget is not None else None,
    )




# Programme costs ----------------------------------------------------------------------------


def programme_costs(
    conn: Conn, user_id: UUID, to: str, living_monthly: Decimal, country: str | None, prefs: Preferences
) -> ProgrammeCosts:
    """Each programme's estimate, from the same calculation as the programme page.

    Logged expenses are listed beside it, never added to the totals on the Overview.
    """
    table = RateTable.load(conn, user_id)
    expenses = conn.execute(
        "select * from app.expense where user_id = %s and recurrence = 'none'", [user_id]
    ).fetchall()
    programmes = conn.execute(
        "select p.*, u.name as university, u.country, a.id as application_id, a.status, "
        "a.fee_amount, a.fee_currency, a.fee_status from app.programme p "
        "join app.university u on u.id = p.university_id "
        "join app.application a on a.programme_id = p.id "
        "where p.user_id = %s and p.accepted and a.status <> 'archived' and (%s::text is null or u.country = %s) "
        "order by p.name", [user_id, country, country],
    ).fetchall()
    funding = {}
    for f in conn.execute("select * from app.funding where user_id = %s", [user_id]).fetchall():
        funding.setdefault(f["programme_id"], []).append(f)
    out = []
    for p in programmes:
        # The box on the page overrides the saved living cost; empty means use the saved one.
        estimate = cost_estimate(
            conn, user_id, p, funding.get(p["id"], []), prefs, to=to,
            living_monthly=living_monthly if living_monthly > 0 else None,
        )
        by = {x.key: x.amount for x in estimate.lines}
        linked_rows = [
            e for e in expenses
            if e["application_id"] == p["application_id"]
            or (e["application_id"] is None and e["university_id"] == p["university_id"])
        ]
        # Already in the estimate, or (a blocked account) money to show rather than to spend.
        covered = {"application_fee", "blocked_account"}
        covered |= {key for key in ("tuition", "living") if by.get(key) is not None}
        converted = [
            _convert(e["amount"], e["currency"], to, table, None, None).amount
            for e in linked_rows if e["amount"] is not None and e["category"] not in covered
        ]
        missing = [m for m in estimate.missing if m not in ("semester contribution",)]
        if "application fee" in missing:
            missing = [("fee" if m == "application fee" else m) for m in missing]
        missing = ["rate" if m == "exchange rate" else ("living" if m == "living costs" else m) for m in missing]
        if any(c is None for c in converted):
            missing.append("rate")
        linked = money(sum((c for c in converted if c is not None), Decimal(0)))
        fee = by.get("fee")
        # The fee is the application's own figure; its logged expense follows it, so it is counted once.
        shown_fee = fee
        total = money(
            (by.get("tuition") or Decimal(0)) + (by.get("contribution") or Decimal(0))
            + (shown_fee or Decimal(0)) + linked + (by.get("living") or Decimal(0))
        )
        out.append(ProgrammeCost(
            programme_id=p["id"], name=p["name"], university=p["university"], status=p["status"],
            tuition_total=by.get("tuition"), application_fee=shown_fee, linked=linked,
            living=by.get("living"), contribution=by.get("contribution"),
            funding=estimate.funding if estimate.funding else None,
            total=total, missing=list(dict.fromkeys(missing)), cheapest=False,
        ))
    # A total with a figure missing is not comparable with a whole one.
    gaps_ = {"tuition", "duration", "living", "fee", "rate"}
    complete = [c for c in out if not (gaps_ & set(c.missing))]
    if len(complete) > 1:
        low = min(c.total for c in complete)
        for c in complete:
            c.cheapest = c.total == low
    out.sort(key=lambda c: (bool(gaps_ & set(c.missing)), c.total))
    budget = _overall(prefs, to, table)
    return ProgrammeCosts(currency=to, living_monthly=living_monthly, programmes=out, budget=budget)
