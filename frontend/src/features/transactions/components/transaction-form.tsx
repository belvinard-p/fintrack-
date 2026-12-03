"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useCreateTransaction } from "../hooks/use-create-transaction";
import { useCategories } from "@/features/categories";
import { useAccounts } from "@/features/accounts";
import { useBudgetStatus } from "@/features/budgets";
import { getCurrentMonth, projectBudgetImpact } from "@/features/budgets/utils";
import {
  useCreateRecurringTransaction,
  useGenerateDueTransactions,
} from "@/features/recurring-transactions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AmountSumInput } from "@/components/amount-sum-input";
import { Label } from "@/components/ui/label";
import { CategoryDot } from "@/components/category-dot";
import { FrequencyToggle, type TransactionFrequency } from "@/components/frequency-toggle";
import { useLanguage } from "@/lib/i18n";
import { stripDigits } from "@/lib/text";
import { extractErrorMessage } from "@/lib/error";
import { getTodayIso, getFirstDayOfCurrentMonthIso } from "@/lib/date";
import { sumAmounts, toSignedAmount } from "@/lib/amount";
import {
  Combobox,
  ComboboxContent,
  ComboboxItem,
  ComboboxTrigger,
  ComboboxValue,
} from "@/components/ui/combobox";

export function TransactionForm() {
  const { t } = useLanguage();
  const [frequency, setFrequency] = useState<TransactionFrequency>("once");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [accountId, setAccountId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const createTransaction = useCreateTransaction();
  const createRecurring = useCreateRecurringTransaction();
  const generateDue = useGenerateDueTransactions();
  const { data: categories } = useCategories();
  const { data: accounts } = useAccounts();
  const selectedAccountId = accountId || (accounts?.[0] ? String(accounts[0].id) : "");
  const { data: budgetStatuses } = useBudgetStatus(getCurrentMonth());

  // The field may hold several amounts ("1500 + 2000"); everything below works on their total.
  const total = sumAmounts(amount);
  const totalValue = total === null ? "" : String(total);

  const isPending = createTransaction.isPending || createRecurring.isPending;
  const dayOfMonth = date ? Math.min(Number(date.split("-")[2]), 28) : null;

  const matchingBudget = budgetStatuses?.find((s) => String(s.category_id) === categoryId);
  const budgetImpact =
    frequency === "once" ? projectBudgetImpact(matchingBudget, Number(totalValue)) : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    try {
      if (frequency === "recurring") {
        await createRecurring.mutateAsync({
          account_id: Number(selectedAccountId),
          description,
          amount: toSignedAmount(totalValue, "expense"),
          day_of_month: dayOfMonth as number,
          start_date: date,
          category_id: categoryId ? parseInt(categoryId, 10) : null,
        });
        await generateDue.mutateAsync();
        toast.success(t("recurring.form.created"));
      } else {
        await createTransaction.mutateAsync({
          account_id: Number(selectedAccountId),
          date,
          description,
          amount: toSignedAmount(totalValue, "expense"),
          category_id: categoryId ? parseInt(categoryId, 10) : null,
        });
        toast.success(t("transactions.form.added"));
      }
      setFrequency("once");
      setDate("");
      setDescription("");
      setAmount("");
      setCategoryId("");
    } catch (err) {
      setError(extractErrorMessage(err, t("transactions.form.error")));
    }
  }

  function submitLabel(pending: boolean, freq: TransactionFrequency) {
    if (pending) return t("transactions.form.adding");
    if (freq === "recurring") return t("recurring.form.submit");
    return t("transactions.form.submit");
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <p className="text-red-600 text-sm">{error}</p>}

      <div className="space-y-2">
        <Label>{t("transactions.form.frequency")}</Label>
        <FrequencyToggle
          value={frequency}
          onChange={setFrequency}
          onceLabel={t("transactions.form.once")}
          recurringLabel={t("transactions.form.recurring")}
          idPrefix="transaction-frequency"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="date">
          {frequency === "recurring" ? t("transactions.form.startDate") : t("transactions.form.date")}
        </Label>
        <Input
          id="date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          min={frequency === "once" ? getFirstDayOfCurrentMonthIso() : undefined}
          max={frequency === "once" ? getTodayIso() : undefined}
          required
        />
        {frequency === "recurring" && dayOfMonth && (
          <p className="text-xs text-muted-foreground">
            {t("transactions.form.recurringHint", { day: dayOfMonth })}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">{t("transactions.form.description")}</Label>
        <Input
          id="description"
          type="text"
          value={description}
          onChange={(e) => setDescription(stripDigits(e.target.value))}
          required
        />

      </div>

      <div className="space-y-2">
        <Label htmlFor="amount">{t("transactions.form.amount")}</Label>
        <AmountSumInput
          id="amount"
          value={amount}
          onChange={setAmount}
          placeholder={t("transactions.form.amountPlaceholder")}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="account">{t("transactions.form.account")}</Label>
        <Combobox
          value={selectedAccountId}
          onValueChange={(value) => setAccountId(value ?? "")}
          items={accounts?.map((account) => ({
            value: String(account.id),
            label: account.name,
          }))}
        >
          <ComboboxTrigger id="account" className="w-full">
            <ComboboxValue placeholder={t("transactions.form.selectAccount")} />
          </ComboboxTrigger>
          <ComboboxContent
            searchPlaceholder={t("transactions.form.searchAccount")}
            emptyMessage={t("transactions.form.noAccountFound")}
          >
            {accounts?.map((account) => (
              <ComboboxItem key={account.id} value={String(account.id)}>
                {account.name}
              </ComboboxItem>
            ))}
          </ComboboxContent>
        </Combobox>
      </div>

      <div className="space-y-2">
        <Label htmlFor="category">{t("transactions.form.category")}</Label>
        <Combobox
          value={categoryId}
          onValueChange={(value) => setCategoryId(value ?? "")}
          items={categories?.map((category) => ({
            value: String(category.id),
            label: category.name,
          }))}
        >
          <ComboboxTrigger id="category" className="w-full">
            <ComboboxValue placeholder={t("transactions.form.uncategorized")} />
          </ComboboxTrigger>
          <ComboboxContent
            searchPlaceholder={t("transactions.form.searchCategory")}
            emptyMessage={t("transactions.form.noCategoryFound")}
          >
            {categories?.map((category) => (
              <ComboboxItem key={category.id} value={String(category.id)}>
                <CategoryDot categoryId={category.id} />
                {category.name}
              </ComboboxItem>
            ))}
          </ComboboxContent>
        </Combobox>
        {budgetImpact?.exceeds && matchingBudget && (
          <p role="alert" className="text-sm text-destructive">
            {t("transactions.form.overBudgetWarning", {
              category: matchingBudget.category_name,
              projected: budgetImpact.projected.toFixed(2),
              limit: budgetImpact.limit.toFixed(2),
            })}
          </p>
        )}
      </div>

      <Button type="submit" className="w-full" disabled={isPending || !date || !description || !total || !selectedAccountId}>
        {submitLabel(isPending, frequency)}
      </Button>
    </form>
  );
}
