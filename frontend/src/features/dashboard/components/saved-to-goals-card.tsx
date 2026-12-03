"use client";

import { useLanguage } from "@/lib/i18n";

/** Money moved into savings goals: shown next to expenses, but not counted as spending. */
export function SavedToGoalsCard({ total }: Readonly<{ total: string }>) {
  const { t } = useLanguage();
  if (Number(total) <= 0) return null;

  return (
    <div className="space-y-1 rounded-lg border p-4">
      <p className="text-sm text-muted-foreground">{t("dashboard.summary.savedToGoals")}</p>
      <p className="text-2xl font-semibold text-blue-600 dark:text-blue-400">{Number(total).toFixed(2)}</p>
      <p className="text-xs text-muted-foreground">{t("dashboard.summary.savedToGoalsHint")}</p>
    </div>
  );
}
