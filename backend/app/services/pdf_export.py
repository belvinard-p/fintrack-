import calendar
from datetime import date, datetime, timezone
from decimal import Decimal
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.graphics.shapes import Drawing, Rect
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

REPORT_TYPES = ("summary", "detail", "full")

PDF_TRANSLATIONS = {
    "en": {
        "title": "FinTrack — Transaction Report",
        "title_summary": "FinTrack — Spending Summary",
        "title_detail": "FinTrack — Transaction Statement",
        "account": "Account",
        "generated": "Generated",
        "period": "Period",
        "all_months": "All months",
        "total_income": "Total income",
        "total_expenses": "Total expenses",
        "net": "Net",
        "savings": "Saved toward goals",
        "monthly_summary": "Monthly summary",
        "month": "Month",
        "income": "Income",
        "expenses": "Expenses",
        "spending_by_category": "Spending by category",
        "category": "Category",
        "total": "Total",
        "share": "Share",
        "transactions": "Transactions",
        "date": "Date",
        "description": "Description",
        "type": "Type",
        "amount": "Amount",
        "type_income": "Income",
        "type_expense": "Expense",
        "type_savings": "Savings",
        "uncategorized": "Uncategorized",
        "goal_contribution": "Savings goals",
        "debt_payment": "Debt payments",
        "no_data": "No transactions for this period.",
        "page": "Page",
        "months": [
            "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December",
        ],
    },
    "fr": {
        "title": "FinTrack — Rapport de transactions",
        "title_summary": "FinTrack — Synthèse des dépenses",
        "title_detail": "FinTrack — Relevé des transactions",
        "account": "Compte",
        "generated": "Généré le",
        "period": "Période",
        "all_months": "Tous les mois",
        "total_income": "Total des revenus",
        "total_expenses": "Total des dépenses",
        "net": "Solde net",
        "savings": "Épargné vers les objectifs",
        "monthly_summary": "Résumé mensuel",
        "month": "Mois",
        "income": "Revenu",
        "expenses": "Dépenses",
        "spending_by_category": "Dépenses par catégorie",
        "category": "Catégorie",
        "total": "Total",
        "share": "Part",
        "transactions": "Transactions",
        "date": "Date",
        "description": "Description",
        "type": "Type",
        "amount": "Montant",
        "type_income": "Revenu",
        "type_expense": "Dépense",
        "type_savings": "Épargne",
        "uncategorized": "Non catégorisé",
        "goal_contribution": "Objectifs d'épargne",
        "debt_payment": "Remboursement de dettes",
        "no_data": "Aucune transaction pour cette période.",
        "page": "Page",
        "months": [
            "janvier", "février", "mars", "avril", "mai", "juin",
            "juillet", "août", "septembre", "octobre", "novembre", "décembre",
        ],
    },
}

HEADER_COLOR = colors.HexColor("#0f172a")
ROW_ALT_COLOR = colors.HexColor("#f1f5f9")
INCOME_COLOR = colors.HexColor("#059669")
EXPENSE_COLOR = colors.HexColor("#dc2626")
SAVINGS_COLOR = colors.HexColor("#2563eb")
MUTED_COLOR = colors.HexColor("#64748b")
CARD_COLOR = colors.HexColor("#f8fafc")
GRID_COLOR = colors.HexColor("#e2e8f0")


def format_amount(value, lang: str = "en") -> str:
    """Thousands separators, and decimals only when there are cents: 400000.00 -> "400,000" / "400 000"."""
    value = Decimal(value)
    has_cents = value != value.to_integral_value()
    text = f"{abs(value):,.2f}" if has_cents else f"{abs(value):,.0f}"
    if lang == "fr":
        text = text.replace(",", " ").replace(".", ",")
    return f"-{text}" if value < 0 else text


def _source(tx) -> str | None:
    source = getattr(tx, "source", None)
    return getattr(source, "value", source)


def is_savings(tx) -> bool:
    return _source(tx) == "goal_contribution"


def category_label(tx, category_names: dict, t: dict) -> str:
    """Category name; goal contributions and debt payments have none, so they are labelled by origin."""
    name = category_names.get(tx.category_id)
    if name:
        return name
    source = _source(tx)
    if source in ("goal_contribution", "debt_payment"):
        return t[source]
    return t["uncategorized"]


def build_month_rows(transactions, monthly_incomes: dict) -> list[tuple[str, Decimal | None, Decimal]]:
    """One (month, income, expenses) row per month. Money put toward goals is saved, not spent, so it is excluded."""
    months = sorted({t.date.strftime("%Y-%m") for t in transactions})
    rows = []
    for month in months:
        expenses = sum(
            (
                abs(t.amount)
                for t in transactions
                if t.date.strftime("%Y-%m") == month and t.amount < 0 and not is_savings(t)
            ),
            Decimal("0"),
        )
        rows.append((month, monthly_incomes.get(month), expenses))
    return rows


def build_savings_by_month(transactions) -> dict[str, Decimal]:
    savings: dict[str, Decimal] = {}
    for tx in transactions:
        if is_savings(tx) and tx.amount < 0:
            month = tx.date.strftime("%Y-%m")
            savings[month] = savings.get(month, Decimal("0")) + abs(tx.amount)
    return savings


def compute_totals(month_rows) -> tuple[Decimal, Decimal, Decimal]:
    total_income = sum((income for _, income, _ in month_rows if income is not None), Decimal("0"))
    total_expenses = sum((expenses for _, _, expenses in month_rows), Decimal("0"))
    return total_income, total_expenses, total_income - total_expenses


def period_label(t: dict, date_from: date | None, date_to: date | None) -> str:
    if date_from and date_to:
        last_day = calendar.monthrange(date_from.year, date_from.month)[1]
        if date_from.day == 1 and date_to == date(date_from.year, date_from.month, last_day):
            return f"{t['months'][date_from.month - 1]} {date_from.year}"
        return f"{date_from.isoformat()} → {date_to.isoformat()}"
    if date_from:
        return f"≥ {date_from.isoformat()}"
    if date_to:
        return f"≤ {date_to.isoformat()}"
    return t["all_months"]


def _numbered_canvas(left_text: str, page_label: str):
    """Canvas that writes "Page X / Y" and a small footer on every page (the total is only known at the end)."""

    class NumberedCanvas(canvas.Canvas):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, **kwargs)
            self._saved_pages = []

        def showPage(self):
            self._saved_pages.append(dict(self.__dict__))
            self._startPage()

        def save(self):
            total = len(self._saved_pages)
            for state in self._saved_pages:
                self.__dict__.update(state)
                self._draw_footer(total)
                super().showPage()
            super().save()

        def _draw_footer(self, total: int):
            width, _ = A4
            self.setStrokeColor(GRID_COLOR)
            self.line(2 * cm, 1.5 * cm, width - 2 * cm, 1.5 * cm)
            self.setFillColor(MUTED_COLOR)
            self.setFont("Helvetica", 8)
            self.drawString(2 * cm, 1.0 * cm, left_text)
            self.drawRightString(width - 2 * cm, 1.0 * cm, f"{page_label} {self._pageNumber} / {total}")

    return NumberedCanvas


def _kpi_cards(items: list[tuple[str, str, colors.Color]], styles) -> Table:
    label_style = ParagraphStyle("kpi_label", parent=styles["Normal"], fontSize=8, textColor=MUTED_COLOR, leading=10)
    cells = []
    for label, value, color in items:
        value_style = ParagraphStyle(
            "kpi_value", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=13, leading=17, textColor=color
        )
        # A table cell can hold several flowables: label above, value below.
        cells.append([Paragraph(escape(label), label_style), Paragraph(escape(value), value_style)])
    table = Table([cells], colWidths=[17 * cm / len(cells)] * len(cells))
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), CARD_COLOR),
                ("BOX", (0, 0), (-1, -1), 0.5, GRID_COLOR),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, GRID_COLOR),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    return table


def _share_bar(percent: float) -> Drawing:
    width = 4.6 * cm
    drawing = Drawing(width, 0.35 * cm)
    drawing.add(Rect(0, 0, width, 0.35 * cm, fillColor=ROW_ALT_COLOR, strokeColor=None))
    drawing.add(Rect(0, 0, max(width * percent / 100, 1), 0.35 * cm, fillColor=HEADER_COLOR, strokeColor=None))
    return drawing


def generate_transactions_pdf(
    transactions,
    category_names: dict,
    user_email: str,
    monthly_incomes: dict | None = None,
    lang: str = "en",
    report: str = "full",
    date_from: date | None = None,
    date_to: date | None = None,
) -> BytesIO:
    t = PDF_TRANSLATIONS.get(lang, PDF_TRANSLATIONS["en"])
    if report not in REPORT_TYPES:
        report = "full"

    def fmt(value) -> str:
        return format_amount(value, lang)

    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=2 * cm,
        rightMargin=2 * cm,
        topMargin=2 * cm,
        bottomMargin=2.2 * cm,
    )
    styles = getSampleStyleSheet()
    elements = []

    title_key = {"summary": "title_summary", "detail": "title_detail"}.get(report, "title")
    elements.append(Paragraph(t[title_key], styles["Title"]))
    elements.append(Paragraph(f"<b>{t['period']}:</b> {escape(period_label(t, date_from, date_to))}", styles["Normal"]))
    elements.append(Paragraph(f"{t['account']}: {escape(user_email)}", styles["Normal"]))
    elements.append(Spacer(1, 0.5 * cm))

    month_rows = build_month_rows(transactions, monthly_incomes or {})
    savings_by_month = build_savings_by_month(transactions)
    total_income, total_expenses, net = compute_totals(month_rows)
    total_savings = sum(savings_by_month.values(), Decimal("0"))
    # Same definition as the dashboard: what is left once expenses and money put into goals are taken out.
    net -= total_savings

    if not transactions:
        elements.append(Paragraph(t["no_data"], styles["Normal"]))
    else:
        elements.append(
            _kpi_cards(
                [
                    (t["total_income"], fmt(total_income), INCOME_COLOR),
                    (t["total_expenses"], fmt(-total_expenses), EXPENSE_COLOR),
                    (t["net"], fmt(net), INCOME_COLOR if net >= 0 else EXPENSE_COLOR),
                    (t["savings"], fmt(total_savings), SAVINGS_COLOR),
                ],
                styles,
            )
        )
        elements.append(Spacer(1, 0.8 * cm))

        # One month: the cards above already say it all, so the monthly table only appears for several months.
        if report in ("summary", "full") and len(month_rows) > 1:
            elements.append(Paragraph(t["monthly_summary"], styles["Heading2"]))
            monthly_table_rows = [[t["month"], t["income"], t["expenses"], t["type_savings"], t["net"]]]
            for month, income, expenses in month_rows:
                monthly_table_rows.append(
                    [
                        month,
                        fmt(income) if income is not None else "-",
                        fmt(-expenses),
                        fmt(savings_by_month.get(month, Decimal("0"))),
                        fmt(income - expenses - savings_by_month.get(month, Decimal("0")))
                        if income is not None
                        else "-",
                    ]
                )
            monthly_table = Table(monthly_table_rows, colWidths=[3 * cm, 3.5 * cm, 3.5 * cm, 3.5 * cm, 3.5 * cm])
            style = _table_style()
            style.add("ALIGN", (1, 0), (-1, -1), "RIGHT")
            monthly_table.setStyle(style)
            elements.append(monthly_table)
            elements.append(Spacer(1, 0.8 * cm))

        if report in ("summary", "full"):
            category_totals: dict[str, Decimal] = {}
            for tx in transactions:
                if tx.amount >= 0 or is_savings(tx):
                    continue
                name = category_label(tx, category_names, t)
                category_totals[name] = category_totals.get(name, Decimal("0")) + abs(tx.amount)

            if category_totals:
                grand_total = sum(category_totals.values(), Decimal("0"))
                elements.append(Paragraph(t["spending_by_category"], styles["Heading2"]))
                category_rows = [[t["category"], t["total"], t["share"], ""]]
                for name, total in sorted(category_totals.items(), key=lambda item: item[1], reverse=True):
                    percent = float(total / grand_total * 100) if grand_total else 0.0
                    percent_text = f"{percent:.1f}".replace(".", ",") + " %" if lang == "fr" else f"{percent:.1f}%"
                    category_rows.append([escape(name), fmt(total), percent_text, _share_bar(percent)])
                category_table = Table(
                    category_rows,
                    colWidths=[6 * cm, 3.6 * cm, 2.2 * cm, 5.2 * cm],
                    repeatRows=1,
                )
                style = _table_style()
                style.add("ALIGN", (1, 0), (2, -1), "RIGHT")
                style.add("ALIGN", (3, 0), (3, -1), "LEFT")
                style.add("VALIGN", (0, 0), (-1, -1), "MIDDLE")
                category_table.setStyle(style)
                elements.append(category_table)
                elements.append(Spacer(1, 0.8 * cm))

        if report in ("detail", "full"):
            ordered = (
                sorted(transactions, key=lambda tx: (tx.date, getattr(tx, "id", 0) or 0))
                if report == "detail"
                else list(transactions)
            )
            elements.append(Paragraph(t["transactions"], styles["Heading2"]))
            cell_style = ParagraphStyle("cell", parent=styles["Normal"], fontSize=9, leading=11)

            def type_label(tx) -> str:
                if is_savings(tx):
                    return t["type_savings"]
                return t["type_income"] if tx.amount >= 0 else t["type_expense"]

            transaction_rows = [[t["date"], t["description"], t["category"], t["type"], t["amount"]]] + [
                [
                    tx.date.isoformat(),
                    Paragraph(escape(tx.description or ""), cell_style),
                    Paragraph(escape(category_label(tx, category_names, t)), cell_style),
                    type_label(tx),
                    fmt(tx.amount),
                ]
                for tx in ordered
            ]
            transaction_table = Table(
                transaction_rows,
                colWidths=[2.3 * cm, 5.4 * cm, 3.6 * cm, 2.0 * cm, 3.0 * cm],
                repeatRows=1,
            )
            style = _table_style()
            for row_index, tx in enumerate(ordered, start=1):
                if is_savings(tx):
                    color = SAVINGS_COLOR
                else:
                    color = INCOME_COLOR if tx.amount >= 0 else EXPENSE_COLOR
                style.add("TEXTCOLOR", (3, row_index), (4, row_index), color)
                style.add("FONTNAME", (3, row_index), (4, row_index), "Helvetica-Bold")
            transaction_table.setStyle(style)
            elements.append(transaction_table)

    left_text = f"FinTrack · {user_email} · {t['generated']} {generated_at}"
    doc.build(elements, canvasmaker=_numbered_canvas(left_text, t["page"]))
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
            ("GRID", (0, 0), (-1, -1), 0.5, GRID_COLOR),
        ]
    )
