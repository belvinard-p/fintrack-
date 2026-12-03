"use client";

import { useMonthlySummary } from "../hooks/use-monthly-summary";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CategoryBreakdownList } from "./category-breakdown-list";
import { SavedToGoalsCard } from "./saved-to-goals-card";
import { PeriodDelta } from "./period-delta";
import { MonthlyIncomeDialog, useMonthlyIncome } from "@/features/income";
import { useLanguage } from "@/lib/i18n";
import { amountColorClass, formatSignedAmount } from "@/lib/amount";

export function MonthlySummaryCard({ month }: Readonly<{ month: string }>) {
  const { t } = useLanguage();
  const { data: summary, isLoading, error } = useMonthlySummary(month);
  const { data: income } = useMonthlyIncome(month);

  const totalExpenses = Number(summary?.total_expenses ?? 0);
  const categories = summary?.expenses_by_category ?? [];

  const remaining = income?.is_set ? Number(income.remaining) : null;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>{t("dashboard.summary.title")}</CardTitle>
          {summary?.income_set && <MonthlyIncomeDialog month={month} />}
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        <div aria-live="polite">
          {isLoading && <Skeleton className="h-24 w-full" />}
          {error && <p className="text-red-600">{t("dashboard.summary.failedToLoad")}</p>}
        </div>

        {summary && !summary.income_set && (
          <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium">{t("dashboard.summary.onboardingTitle")}</p>
              <p className="text-sm text-muted-foreground">
                {t("dashboard.summary.onboardingBody", { month })}
              </p>
            </div>
            <MonthlyIncomeDialog month={month} />
          </div>
        )}

        {summary && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              {summary.income_set && (
                <div className="space-y-1 rounded-lg border p-4">
                  <p className="text-sm text-muted-foreground">{t("dashboard.summary.income")}</p>
                  <p className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
                    {Number(summary.total_income).toFixed(2)}
                  </p>
                  <PeriodDelta
                    current={summary.total_income}
                    previous={summary.previous.total_income}
                    goodWhenUp
                    period="month"
                  />
                </div>
              )}

              <div className="space-y-1 rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">{t("dashboard.summary.expenses")}</p>
                <p className="text-2xl font-semibold text-red-600 dark:text-red-400">
                  {Number(summary.total_expenses).toFixed(2)}
                </p>
                <PeriodDelta
                  current={summary.total_expenses}
                  previous={summary.previous.total_expenses}
                  goodWhenUp={false}
                  period="month"
                />
              </div>

              <SavedToGoalsCard total={summary.total_savings} />

              {summary.income_set && (
                <>
                  <div className="space-y-1 rounded-lg border p-4">
                    <p className="text-sm text-muted-foreground">{t("dashboard.summary.net")}</p>
                    <p className={`text-2xl font-semibold ${amountColorClass(summary.net)}`}>
                      {formatSignedAmount(Number(summary.net).toFixed(2))}
                    </p>
                    <PeriodDelta current={summary.net} previous={summary.previous.net} goodWhenUp period="month" />
                  </div>

                  <div className="space-y-1 rounded-lg border p-4">
                    <p className="text-sm text-muted-foreground">{t("dashboard.summary.savingsRate")}</p>
                    {summary.savings_rate === null ? (
                      <p className="text-sm text-muted-foreground">{t("dashboard.summary.savingsRateNA")}</p>
                    ) : (
                      <p className={`text-2xl font-semibold ${amountColorClass(summary.savings_rate)}`}>
                        {summary.savings_rate}%
                      </p>
                    )}
                  </div>

                  {remaining !== null && (
                    <div className="space-y-1 rounded-lg border p-4">
                      <p className="text-sm text-muted-foreground">{t("income.remaining")}</p>
                      <p className={`text-2xl font-semibold ${amountColorClass(remaining)}`}>
                        {remaining.toFixed(2)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t("dashboard.summary.budgetedOf", {
                          budgeted: Number(income?.total_budgeted ?? 0).toFixed(2),
                          income: Number(income?.amount ?? 0).toFixed(2),
                        })}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>

            <CategoryBreakdownList categories={categories} totalExpenses={totalExpenses} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
