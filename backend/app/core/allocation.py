from datetime import date
from decimal import Decimal
from typing import Optional

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.budget import Budget
from app.models.goal import GoalAllocation, GoalContribution
from app.models.monthly_income import MonthlyIncome
from app.models.transaction import Transaction, TransactionSource


def total_allocated(
    db: Session,
    user_id: int,
    month: str,
    exclude_budget_id: Optional[int] = None,
    exclude_allocation_id: Optional[int] = None,
) -> Decimal:
    """Sum of everything already assigned a job this month: budget category
    limits plus planned goal allocations."""
    budgets_query = db.query(func.coalesce(func.sum(Budget.monthly_limit), 0)).filter(
        Budget.user_id == user_id, Budget.month == month
    )
    if exclude_budget_id is not None:
        budgets_query = budgets_query.filter(Budget.id != exclude_budget_id)

    allocations_query = db.query(func.coalesce(func.sum(GoalAllocation.amount), 0)).filter(
        GoalAllocation.user_id == user_id, GoalAllocation.month == month
    )
    if exclude_allocation_id is not None:
        allocations_query = allocations_query.filter(GoalAllocation.id != exclude_allocation_id)

    return Decimal(budgets_query.scalar()) + Decimal(allocations_query.scalar())


def remaining_income(
    db: Session,
    user_id: int,
    month: str,
    exclude_budget_id: Optional[int] = None,
    exclude_allocation_id: Optional[int] = None,
) -> Optional[Decimal]:
    """Income left to assign this month, or None if no income was declared
    for this month (meaning there's no cap at all)."""
    income = (
        db.query(MonthlyIncome)
        .filter(MonthlyIncome.user_id == user_id, MonthlyIncome.month == month)
        .first()
    )
    if income is None:
        return None

    return Decimal(income.amount) - total_allocated(
        db, user_id, month, exclude_budget_id, exclude_allocation_id
    )


INCOME_FULLY_COMMITTED = "income_fully_committed"


def _month_bounds(month: str) -> tuple[date, date]:
    year, month_number = int(month[:4]), int(month[5:7])
    start = date(year, month_number, 1)
    end = date(year + 1, 1, 1) if month_number == 12 else date(year, month_number + 1, 1)
    return start, end


def committed_total(
    db: Session,
    user_id: int,
    month: str,
    extra_goal: Optional[tuple[int, Decimal]] = None,
    extra_spend: Optional[tuple[Optional[int], Decimal]] = None,
) -> Decimal:
    """Money already spoken for this month, whether or not it has been spent yet.

    - each budgeted category counts for whichever is larger, its limit or what was actually spent in it;
    - spending in a category with no budget counts as it is spent;
    - each goal counts for whichever is larger, its planned allocation or what was actually put into it.

    extra_goal / extra_spend add a hypothetical contribution (goal id, amount) or expense (category id, amount) so a
    caller can ask "would this still fit?" before creating it.
    """
    start, end = _month_bounds(month)

    limits = {
        category_id: Decimal(limit)
        for category_id, limit in db.query(Budget.category_id, Budget.monthly_limit).filter(
            Budget.user_id == user_id, Budget.month == month
        )
    }
    spent: dict[Optional[int], Decimal] = {
        category_id: Decimal(total)
        for category_id, total in db.query(Transaction.category_id, func.sum(-Transaction.amount))
        .filter(
            Transaction.user_id == user_id,
            Transaction.amount < 0,
            Transaction.source != TransactionSource.goal_contribution,
            Transaction.date >= start,
            Transaction.date < end,
        )
        .group_by(Transaction.category_id)
    }
    if extra_spend is not None:
        category_id, amount = extra_spend
        spent[category_id] = spent.get(category_id, Decimal("0")) + amount

    spending = sum(
        (max(limits.get(category_id, Decimal("0")), amount) for category_id, amount in spent.items()),
        Decimal("0"),
    ) + sum((limit for category_id, limit in limits.items() if category_id not in spent), Decimal("0"))

    planned = {
        goal_id: Decimal(amount)
        for goal_id, amount in db.query(GoalAllocation.goal_id, GoalAllocation.amount).filter(
            GoalAllocation.user_id == user_id, GoalAllocation.month == month
        )
    }
    contributed = {
        goal_id: Decimal(total)
        for goal_id, total in db.query(GoalContribution.goal_id, func.sum(-Transaction.amount))
        .join(Transaction, Transaction.id == GoalContribution.transaction_id)
        .filter(GoalContribution.user_id == user_id, Transaction.date >= start, Transaction.date < end)
        .group_by(GoalContribution.goal_id)
    }
    if extra_goal is not None:
        goal_id, amount = extra_goal
        contributed[goal_id] = contributed.get(goal_id, Decimal("0")) + amount

    savings = sum(
        (max(planned.get(goal_id, Decimal("0")), contributed.get(goal_id, Decimal("0"))) for goal_id in {*planned, *contributed}),
        Decimal("0"),
    )
    return spending + savings


def ensure_within_income(
    db: Session,
    user_id: int,
    month: str,
    extra_goal: Optional[tuple[int, Decimal]] = None,
    extra_spend: Optional[tuple[Optional[int], Decimal]] = None,
) -> None:
    """Refuse an action that would commit more than the month's income.

    Budgets, planned and actual savings, and unbudgeted spending must all fit in the declared income. An action that
    does not raise the commitment (a contribution inside the planned allocation, spending inside a budget) is always
    allowed. With no income declared for the month there is no cap, as for budgets and allocations.
    """
    income = (
        db.query(MonthlyIncome)
        .filter(MonthlyIncome.user_id == user_id, MonthlyIncome.month == month)
        .first()
    )
    if income is None:
        return

    before = committed_total(db, user_id, month)
    after = committed_total(db, user_id, month, extra_goal=extra_goal, extra_spend=extra_spend)
    available = Decimal(income.amount)
    if after > available and after > before:
        left = max(available - before, Decimal("0"))
        # A code plus values, so the frontend can show it in the user's language; "message" is for API users.
        raise HTTPException(
            status_code=400,
            detail={
                "code": INCOME_FULLY_COMMITTED,
                "message": (
                    f"Not enough income left for {month}: your budgets, savings and other spending already commit "
                    f"{before:.2f} of {available:.2f} ({left:.2f} left). "
                    "Plan it in your budget or goal allocation first, or raise this month's income."
                ),
                "params": {"month": month, "committed": f"{before:.2f}", "income": f"{available:.2f}", "left": f"{left:.2f}"},
            },
        )
