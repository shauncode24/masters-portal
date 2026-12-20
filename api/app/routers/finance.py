"""Expenses, budgets, exchange rates and totals."""

from datetime import date
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Request, Response

from .. import clock
from ..deps import User, UserDb
from ..schemas_finance import (
    BudgetIn, BudgetList, Currency, ExpenseIn, ExpenseList, ExpenseOut, Horizon, Imported,
    ProgrammeCosts, RateIn, RateList, StarterIn, FinanceSummary,
)
from ..schemas_planner import Country
from ..services import account, downloads, finance, rates
from ..services.activity import log
from ..services.rates import RateUnavailable

router = APIRouter(prefix="/finance", tags=["finance"])


def _prefs(user: User, db: UserDb):
    return account.get_me(db, user.id, user.email).preferences


@router.get("/summary")
def finance_summary(
    user: User, db: UserDb, currency: Currency = "INR", horizon: Horizon = "sem1",
    country: Country | None = None,
) -> FinanceSummary:
    # The toggle decides; a value sent by an old screen is ignored.
    active = account.active_country(db, user.id)
    return finance.summary(db, user.id, _prefs(user, db), currency, horizon, active, clock.today())


@router.get("/expenses")
def list_expenses(user: User, db: UserDb, currency: Currency = "INR") -> ExpenseList:
    return finance.list_expenses(db, user.id, currency, account.active_country(db, user.id))


@router.get("/expenses.csv", response_class=Response, responses={200: {"content": {"text/csv": {}}}})
def expenses_file(user: User, db: UserDb, currency: Currency = "INR") -> Response:
    listed = finance.list_expenses(db, user.id, currency, account.active_country(db, user.id))
    return Response(
        downloads.expenses(listed.expenses, currency), media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="expenses.csv"'},
    )


@router.post("/expenses", status_code=201)
def add_expense(
    data: ExpenseIn, request: Request, user: User, db: UserDb, currency: Currency = "INR"
) -> ExpenseOut:
    expense_id = finance.create_expense(db, user.id, data, request.app.state.fx)
    amount = f" ({data.amount:,.2f} {data.currency or ''})".replace(" )", ")") if data.amount is not None else ""
    log(db, user.id, "expense.created", {
        "expense": str(expense_id), "message": f"Added the expense “{data.title}”{amount}.",
    })
    return finance.get_expense(db, user.id, expense_id, currency)


@router.patch("/expenses/{expense_id}")
def edit_expense(
    expense_id: UUID, data: ExpenseIn, request: Request, user: User, db: UserDb,
    currency: Currency = "INR",
) -> ExpenseOut:
    finance.update_expense(db, user.id, expense_id, data, request.app.state.fx)
    return finance.get_expense(db, user.id, expense_id, currency)


@router.delete("/expenses/{expense_id}", status_code=204)
def remove_expense(expense_id: UUID, user: User, db: UserDb) -> None:
    finance.delete_expense(db, user.id, expense_id)
    log(db, user.id, "expense.deleted", {"expense": str(expense_id)})


@router.post("/expenses/{expense_id}/pay")
def pay_expense(
    expense_id: UUID, request: Request, user: User, db: UserDb, currency: Currency = "INR"
) -> ExpenseOut:
    finance.update_expense(db, user.id, expense_id, ExpenseIn(status="paid"), request.app.state.fx)
    return finance.get_expense(db, user.id, expense_id, currency)


@router.post("/starter", status_code=201)
def starter(data: StarterIn, user: User, db: UserDb) -> Imported:
    return finance.add_starter(db, user.id, data.country)


@router.get("/budgets")
def list_budgets(user: User, db: UserDb, currency: Currency = "INR") -> BudgetList:
    return finance.list_budgets(db, user.id, currency, account.active_country(db, user.id))


@router.put("/budgets")
def save_budget(data: BudgetIn, user: User, db: UserDb, currency: Currency = "INR") -> BudgetList:
    finance.save_budget(db, user.id, data)
    return finance.list_budgets(db, user.id, currency, account.active_country(db, user.id))


@router.delete("/budgets/{budget_id}")
def remove_budget(
    budget_id: UUID, user: User, db: UserDb, currency: Currency = "INR"
) -> BudgetList:
    finance.delete_budget(db, user.id, budget_id)
    return finance.list_budgets(db, user.id, currency, account.active_country(db, user.id))


@router.get("/rates")
def list_rates(user: User, db: UserDb) -> RateList:
    return finance.list_rates(db, user.id)


@router.post("/rates/refresh")
def refresh_rates(request: Request, user: User, db: UserDb) -> RateList:
    """Fetch today's rates from Frankfurter. If it cannot be reached, the stored ones stay."""
    error = None
    try:
        rates.refresh(db, user.id, request.app.state.fx)
    except RateUnavailable:
        error = "The rate service could not be reached. Stored rates are still used."
    return finance.list_rates(db, user.id, error)


@router.put("/rates")
def enter_rate(data: RateIn, user: User, db: UserDb) -> RateList:
    finance.save_manual_rate(
        db, user.id, data.base, data.quote, data.rate, data.rate_date or clock.today()
    )
    return finance.list_rates(db, user.id)


@router.get("/programmes")
def programme_costs(
    user: User, db: UserDb, currency: Currency = "INR",
    living_monthly: Annotated[Decimal, Query(ge=0, le=100000000)] = Decimal(0),
    country: Country | None = None,
) -> ProgrammeCosts:
    active = account.active_country(db, user.id)
    return finance.programme_costs(db, user.id, currency, living_monthly, active, _prefs(user, db))
