"""Expenses, budgets and totals. All arithmetic is deterministic and uses stored rates; a cost with
no amount is flagged, never counted as zero, and nothing is converted without a stored rate."""

import calendar
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID

from psycopg.types.json import Jsonb

from ..db import Conn
from ..errors import api_error
from ..schemas import Preferences
from ..schemas_finance import (
    BudgetIn, BudgetList, BudgetOut, CategoryRow, Converted, DEFAULT_STAGE, ExpenseIn, ExpenseList,
    ExpenseOut, Imported, Insight, MonthRow, Payment, ProgrammeCost, ProgrammeCosts, RateList,
    RateOut, ScopeRow, StageRow, STAGES, FinanceSummary, Unknown,
)
from . import profile as profile_service
from . import rates
from .profile import insert_row, update_row
from .rates import Frankfurter, RateTable, RateUnavailable

TWO = Decimal("0.01")
INTAKE_MONTH = {"spring": 1, "summer": 5, "fall": 8, "winter": 10}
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
    day = min(row["expense_date"], date.today())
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


def list_expenses(conn: Conn, user_id: UUID, to: str) -> ExpenseList:
    table = RateTable.load(conn, user_id)
    out = [_out(r, to, table) for r in _rows(conn, user_id)]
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


def create_expense(conn: Conn, user_id: UUID, data: ExpenseIn, fx: Frankfurter) -> UUID:
    if not data.title:
        raise api_error(422, "expense_incomplete", "Give the expense a title.")
    _check_links(conn, user_id, data)
    values = {f: getattr(data, f) for f in _FIELDS if getattr(data, f) is not None}
    values.setdefault("category", "other")
    values.setdefault("stage", DEFAULT_STAGE[values["category"]])
    row = insert_row(conn, "expense", {"user_id": user_id, **values})
    if row["status"] == "paid":
        lock_rates(conn, user_id, fx, row)
    return row["id"]


def update_expense(conn: Conn, user_id: UUID, expense_id: UUID, data: ExpenseIn, fx: Frankfurter) -> None:
    current = conn.execute(
        "select * from app.expense where id = %s and user_id = %s", [expense_id, user_id]
    ).fetchone()
    if not current:
        raise _missing
    _check_links(conn, user_id, data)
    values = {}
    for f in _FIELDS:
        if f in data.model_fields_set:
            value = getattr(data, f)
            if value is None and f in _REQUIRED:
                raise api_error(422, "expense_incomplete", f"{f.replace('_', ' ').capitalize()} cannot be empty.")
            values[f] = value
    update_row(conn, "expense", expense_id, user_id, values)
    row = conn.execute("select * from app.expense where id = %s", [expense_id]).fetchone()
    if row["status"] != "paid":
        if row["locked_rates"]:
            conn.execute("update app.expense set locked_rates = null where id = %s", [expense_id])
    elif row["status"] != current["status"] or any(
        row[k] != current[k] for k in ("amount", "currency", "expense_date")
    ):
        lock_rates(conn, user_id, fx, row)


def delete_expense(conn: Conn, user_id: UUID, expense_id: UUID) -> None:
    if not conn.execute(
        "delete from app.expense where id = %s and user_id = %s returning id", [expense_id, user_id]
    ).fetchone():
        raise _missing
    # The receipt files stay, under "other".
    profile_service._release_documents(conn, user_id, f"receipt:{expense_id}")


def add_starter(conn: Conn, user_id: UUID, country: str) -> Imported:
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


def import_application_fees(conn: Conn, user_id: UUID) -> Imported:
    rows = conn.execute(
        """
        select a.id as application_id, a.fee_amount, a.fee_currency, p.name, p.deadline,
               u.id as university_id, u.name as university, u.country
        from app.application a join app.programme p on p.id = a.programme_id
        join app.university u on u.id = p.university_id
        where a.user_id = %s and a.fee_amount is not null and p.accepted
          and not exists (select 1 from app.expense e where e.application_id = a.id
                          and e.category = 'application_fee')
        """,
        [user_id],
    ).fetchall()
    for r in rows:
        insert_row(conn, "expense", {
            "user_id": user_id, "title": f"Application fee: {r['university']}", "category": "application_fee",
            "stage": "application", "amount": r["fee_amount"], "currency": r["fee_currency"],
            "expense_date": r["deadline"] or date.today(), "status": "planned",
            "country": r["country"], "university_id": r["university_id"], "application_id": r["application_id"],
        })
    return Imported(created=len(rows))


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
    overall = next((b for b in budgets if b["scope"] == "overall"), None)
    from_prefs = False
    budget = _budget_amount(overall, to, table) if overall else None
    if budget is None and prefs.budget_amount:
        from_prefs = True
        budget = _convert(Decimal(prefs.budget_amount), prefs.budget_currency, to, table, None, None).amount

    names = {
        u["id"]: u["name"]
        for u in conn.execute("select id, name from app.university where user_id = %s", [user_id]).fetchall()
    }
    scopes = []
    for b in budgets:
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


def list_budgets(conn: Conn, user_id: UUID, to: str) -> BudgetList:
    table = RateTable.load(conn, user_id)
    items = _items(_rows(conn, user_id), to, table, add_months(date.today(), 24), None)
    names = {
        u["id"]: u["name"]
        for u in conn.execute("select id, name from app.university where user_id = %s", [user_id]).fetchall()
    }
    out = []
    for b in conn.execute(
        "select * from app.budget where user_id = %s order by scope, created_at", [user_id]
    ).fetchall():
        key = b["scope_key"]
        mine = {
            "overall": items,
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
        key = ""
    elif data.scope == "stage" and key not in STAGES:
        raise api_error(422, "bad_budget", "Choose one of the stages.")
    elif data.scope == "country" and key not in ("us", "de"):
        raise api_error(422, "bad_budget", "Choose a country.")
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
    if not conn.execute(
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


# Programme costs ----------------------------------------------------------------------------


def programme_costs(
    conn: Conn, user_id: UUID, to: str, living_monthly: Decimal, country: str | None, prefs: Preferences
) -> ProgrammeCosts:
    table = RateTable.load(conn, user_id)
    expenses = conn.execute(
        "select * from app.expense where user_id = %s and recurrence = 'none'", [user_id]
    ).fetchall()
    programmes = conn.execute(
        "select p.*, u.name as university, u.country, a.id as application_id, a.status, "
        "a.fee_amount, a.fee_currency from app.programme p join app.university u on u.id = p.university_id "
        "join app.application a on a.programme_id = p.id "
        "where p.user_id = %s and p.accepted and a.status <> 'archived' and (%s::text is null or u.country = %s) "
        "order by p.name", [user_id, country, country],
    ).fetchall()
    out = []
    for p in programmes:
        missing = []
        months = p["duration_months"]
        if not months:
            missing.append("duration")
        tuition = None
        if p["tuition_amount"] is None:
            missing.append("tuition")
        elif p["tuition_period"] == "total":
            tuition = _convert(p["tuition_amount"], p["tuition_currency"], to, table, None, None).amount
        elif months:
            per_year = p["tuition_amount"] * (2 if p["tuition_period"] == "semester" else 1)
            tuition = _convert(
                per_year * Decimal(months) / 12, p["tuition_currency"], to, table, None, None
            ).amount
        fee = None
        if p["fee_amount"] is not None:
            fee = _convert(p["fee_amount"], p["fee_currency"], to, table, None, None).amount
        linked_rows = [
            e for e in expenses
            if e["application_id"] == p["application_id"]
            or (e["application_id"] is None and e["university_id"] == p["university_id"])
        ]
        # The application fee counts once: from an expense if there is one, else from the application.
        has_fee_expense = any(e["category"] == "application_fee" for e in linked_rows)
        if p["fee_amount"] is None and not has_fee_expense:
            missing.append("fee")
        converted = [
            _convert(e["amount"], e["currency"], to, table, None, None).amount
            for e in linked_rows if e["amount"] is not None
        ]
        if (
            any(c is None for c in converted)
            or (tuition is None and p["tuition_amount"] is not None and months)
            or (fee is None and p["fee_amount"] is not None)
        ):
            missing.append("rate")
        linked = money(sum((c for c in converted if c is not None), Decimal(0)))
        living = money(living_monthly * months) if months else Decimal(0)
        shown_fee = None if has_fee_expense else fee
        total = money((tuition or Decimal(0)) + (shown_fee or Decimal(0)) + linked + living)
        out.append(ProgrammeCost(
            programme_id=p["id"], name=p["name"], university=p["university"], status=p["status"],
            tuition_total=tuition, application_fee=shown_fee, linked=linked, living=living,
            total=total, missing=list(dict.fromkeys(missing)), cheapest=False,
        ))
    complete = [c for c in out if not ({"tuition", "duration"} & set(c.missing))]
    if len(complete) > 1:
        low = min(c.total for c in complete)
        for c in complete:
            c.cheapest = c.total == low
    out.sort(key=lambda c: (bool({"tuition", "duration"} & set(c.missing)), c.total))
    overall = conn.execute(
        "select * from app.budget where user_id = %s and scope = 'overall'", [user_id]
    ).fetchone()
    budget = _budget_amount(overall, to, table) if overall else None
    if budget is None and prefs.budget_amount:
        budget = _convert(Decimal(prefs.budget_amount), prefs.budget_currency, to, table, None, None).amount
    return ProgrammeCosts(currency=to, living_monthly=living_monthly, programmes=out, budget=budget)
