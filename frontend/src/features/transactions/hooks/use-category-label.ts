import { useCategories } from "@/features/categories";
import { useLanguage } from "@/lib/i18n";
import type { Transaction } from "../types";

/** Name of a transaction's category. Goal contributions and debt payments have none, so they are named by origin. */
export function useCategoryLabel() {
  const { t } = useLanguage();
  const { data: categories } = useCategories();
  const names = new Map((categories ?? []).map((category) => [category.id, category.name]));

  return function categoryLabel(transaction: Pick<Transaction, "category_id" | "source">): string {
    const name = transaction.category_id == null ? undefined : names.get(transaction.category_id);
    if (name) return name;
    if (transaction.source === "goal_contribution") return t("transactions.list.sourceGoalContribution");
    if (transaction.source === "debt_payment") return t("transactions.list.sourceDebtPayment");
    return t("transactions.list.uncategorized");
  };
}
