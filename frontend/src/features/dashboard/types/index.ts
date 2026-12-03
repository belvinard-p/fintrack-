export interface CategorySpending {
  category_id: number | null;
  category_name: string;
  total: string;
}

export interface MonthlySpending {
  month: string;
  total: string;
}


export interface PeriodTotals {
  total_income: string;
  total_expenses: string;
  net: string;
}

export interface MonthlySummary {
  month: string;
  income_set: boolean;
  total_income: string;
  total_expenses: string;
  total_savings: string;
  net: string;
  savings_rate: string | null;
  transaction_count: number;
  previous: PeriodTotals;
  expenses_by_category: CategorySpending[];
}

export interface MonthlyBreakdownItem {
  month: string;
  income: string;
  expenses: string;
}

export interface YearlySummary {
  year: string;
  income_set_months: number;
  total_income: string;
  total_expenses: string;
  total_savings: string;
  net: string;
  savings_rate: string | null;
  transaction_count: number;
  previous: PeriodTotals;
  expenses_by_category: CategorySpending[];
  monthly_breakdown: MonthlyBreakdownItem[];
}
