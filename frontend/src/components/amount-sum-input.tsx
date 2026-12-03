"use client";

import { Input } from "@/components/ui/input";
import { useLanguage } from "@/lib/i18n";
import { hasMultipleAmounts, sanitizeAmountExpression, sumAmounts } from "@/lib/amount";

interface AmountSumInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  title?: string;
}

/** Amount field that also accepts several amounts added with "+", and shows their total as you type. */
export function AmountSumInput({ id, value, onChange, placeholder, disabled, title }: Readonly<AmountSumInputProps>) {
  const { t } = useLanguage();
  const total = sumAmounts(value);
  const isSum = hasMultipleAmounts(value);
  const hintId = `${id}-hint`;

  let hint = t("transactions.form.amountSumTip");
  if (isSum) {
    hint =
      total === null
        ? t("transactions.form.amountSumInvalid")
        : t("transactions.form.amountSumTotal", { total: total.toFixed(2) });
  }

  return (
    <>
      <Input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(sanitizeAmountExpression(e.target.value))}
        placeholder={placeholder}
        disabled={disabled}
        title={title}
        aria-describedby={hintId}
        aria-invalid={value !== "" && total === null ? true : undefined}
      />
      {!disabled && (
        <p
          id={hintId}
          aria-live="polite"
          className={`text-xs ${isSum && total !== null ? "font-medium text-foreground" : "text-muted-foreground"}`}
        >
          {hint}
        </p>
      )}
    </>
  );
}
