from datetime import datetime, timezone
from decimal import Decimal
from io import BytesIO

from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

PDF_TRANSLATIONS = {
    "en": {
        "title": "FinTrack — Transaction Report",
        "account": "Account",
        "generated": "Generated",
        "total_income": "Total income",
        "total_expenses": "Total expenses",
        "net": "Net",
        "monthly_summary": "Monthly summary",
        "month": "Month",
        "income": "Income",
        "expenses": "Expenses",
        "spending_by_category": "Spending by category",
        "category": "Category",
        "total": "Total",
        "transactions": "Transactions",
        "date": "Date",
        "description": "Description",
        "type": "Type",
        "amount": "Amount",
        "type_income": "Income",
        "type_expense": "Expense",
        "uncategorized": "Uncategorized",
        "goal_contribution": "Savings goals",
        "debt_payment": "Debt payments",
    },
    "fr": {
        "title": "FinTrack — Rapport de transactions",
        "account": "Compte",
        "generated": "Généré le",
        "total_income": "Total des revenus",
        "total_expenses": "Total des dépenses",
        "net": "Solde net",
        "monthly_summary": "Résumé mensuel",
        "month": "Mois",
        "income": "Revenu",
        "expenses": "Dépenses",
        "spending_by_category": "Dépenses par catégorie",
        "category": "Catégorie",
        "total": "Total",
        "transactions": "Transactions",
        "date": "Date",
        "description": "Description",
        "type": "Type",
        "amount": "Montant",
        "type_income": "Revenu",
        "type_expense": "Dépense",
        "uncategorized": "Non catégorisé",
        "goal_contribution": "Objectifs d'épargne",
        "debt_payment": "Remboursement de dettes",
    },
}

HEADER_COLOR = colors.HexColor("#0f172a")
ROW_ALT_COLOR = colors.HexColor("#f1f5f9")
INCOME_COLOR = colors.HexColor("#059669")
EXPENSE_COLOR = colors.HexColor("#dc2626")


def category_label(tx, category_names: dict, t: dict) -> str:
    """Category name; goal contributions and debt payments have none, so they are labelled by origin."""
    name = category_names.get(tx.category_id)
    if name:
        return name
    source = getattr(tx, "source", None)
    source = getattr(source, "value", source)
    if source in ("goal_contribution", "debt_payment"):
        return t[source]
    return t["uncategorized"]


def build_month_rows(transactions, monthly_incomes: dict) -> list[tuple[str, Decimal | None, Decimal]]:
    months = sorted({t.date.strftime("%Y-%m") for t in transactions})
    rows = []
    for month in months:
        expenses = sum(
            (abs(t.amount) for t in transactions if t.date.strftime("%Y-%m") == month and t.amount < 0),
            Decimal("0"),
        )
        rows.append((month, monthly_incomes.get(month), expenses))
    return rows


def compute_totals(month_rows) -> tuple[Decimal, Decimal, Decimal]:
    total_income = sum((income for _, income, _ in month_rows if income is not None), Decimal("0"))
    total_expenses = sum((expenses for _, _, expenses in month_rows), Decimal("0"))
    return total_income, total_expenses, total_income - total_expenses


def generate_transactions_pdf(
    transactions,
    category_names: dict,
    user_email: str,
    monthly_incomes: dict | None = None,
    lang: str = "en",
) -> BytesIO:
    t = PDF_TRANSLATIONS.get(lang, PDF_TRANSLATIONS["en"])
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=2 * cm,
        rightMargin=2 * cm,
        topMargin=2 * cm,
        bottomMargin=2 * cm,
    )
    styles = getSampleStyleSheet()
    elements = []

    elements.append(Paragraph(t["title"], styles["Title"]))
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    elements.append(Paragraph(f"{t['account']}: {user_email}", styles["Normal"]))
    elements.append(Paragraph(f"{t['generated']}: {generated_at}", styles["Normal"]))
    elements.append(Spacer(1, 0.5 * cm))

    month_rows = build_month_rows(transactions, monthly_incomes or {})
    total_income, total_expenses, net = compute_totals(month_rows)

    summary_data = [
        [t["total_income"], f"{total_income:.2f}"],
        [t["total_expenses"], f"{-total_expenses:.2f}"],
        [t["net"], f"{net:.2f}"],
    ]
    summary_table = Table(summary_data, colWidths=[8 * cm, 4 * cm])
    summary_table.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("ALIGN", (1, 0), (1, -1), "RIGHT"),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    elements.append(summary_table)
    elements.append(Spacer(1, 0.8 * cm))

    if month_rows:
        elements.append(Paragraph(t["monthly_summary"], styles["Heading2"]))
        monthly_table_rows = [[t["month"], t["income"], t["expenses"], t["net"]]]
        for month, income, expenses in month_rows:
            monthly_table_rows.append(
                [
                    month,
                    f"{income:.2f}" if income is not None else "-",
                    f"{-expenses:.2f}",
                    f"{income - expenses:.2f}" if income is not None else "-",
                ]
            )
        monthly_table = Table(monthly_table_rows, colWidths=[4 * cm, 4 * cm, 4 * cm, 4 * cm])
        monthly_table.setStyle(_table_style())
        elements.append(monthly_table)
        elements.append(Spacer(1, 0.8 * cm))

    category_totals: dict[str, Decimal] = {}
    for tx in transactions:
        if tx.amount >= 0:
            continue
        name = category_label(tx, category_names, t)
        category_totals[name] = category_totals.get(name, Decimal("0")) + tx.amount

    if category_totals:
        elements.append(Paragraph(t["spending_by_category"], styles["Heading2"]))
        category_rows = [[t["category"], t["total"]]] + [
            [name, f"{abs(total):.2f}"]
            for name, total in sorted(category_totals.items(), key=lambda item: abs(item[1]), reverse=True)
        ]
        category_table = Table(category_rows, colWidths=[8 * cm, 4 * cm])
        category_table.setStyle(_table_style())
        elements.append(category_table)
        elements.append(Spacer(1, 0.8 * cm))

    elements.append(Paragraph(t["transactions"], styles["Heading2"]))
    cell_style = ParagraphStyle("cell", parent=styles["Normal"], fontSize=9, leading=11)
    transaction_rows = [[t["date"], t["description"], t["category"], t["type"], t["amount"]]] + [
        [
            tx.date.isoformat(),
            Paragraph(escape(tx.description or ""), cell_style),
            Paragraph(escape(category_label(tx, category_names, t)), cell_style),
            t["type_income"] if tx.amount >= 0 else t["type_expense"],
            f"{tx.amount:.2f}",
        ]
        for tx in transactions
    ]
    transaction_table = Table(
        transaction_rows,
        colWidths=[2.3 * cm, 5.2 * cm, 3.7 * cm, 2.1 * cm, 2.7 * cm],
        repeatRows=1,
    )
    style = _table_style()
    for row_index, tx in enumerate(transactions, start=1):
        color = INCOME_COLOR if tx.amount >= 0 else EXPENSE_COLOR
        style.add("TEXTCOLOR", (3, row_index), (4, row_index), color)
        style.add("FONTNAME", (3, row_index), (4, row_index), "Helvetica-Bold")
    transaction_table.setStyle(style)
    elements.append(transaction_table)

    doc.build(elements)
    buffer.seek(0)
    return buffer


def _table_style() -> TableStyle:
    return TableStyle(
        [
            ("BACKGROUND", (0, 0), (-1, 0), HEADER_COLOR),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("ALIGN", (-1, 0), (-1, -1), "RIGHT"),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, ROW_ALT_COLOR]),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#e2e8f0")),
        ]
    )
