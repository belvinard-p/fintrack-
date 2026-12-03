export type TransactionType = "expense" | "income";

export function getTransactionType(amount: string | number): TransactionType {
  return Number(amount) < 0 ? "expense" : "income";
}

export function toSignedAmount(absoluteAmount: string, type: TransactionType): string {
  const value = Math.abs(Number(absoluteAmount) || 0);
  return String(type === "expense" ? -value : value);
}

export function toAbsoluteAmount(amount: string | number): string {
  if (amount === "" || amount === null || amount === undefined) return "";
  const value = Math.abs(Number(amount));
  return Number.isNaN(value) ? "" : String(value);
}

export function amountColorClass(amount: string | number): string {
  const value = Number(amount);
  if (value > 0) return "text-emerald-600 dark:text-emerald-400";
  if (value < 0) return "text-red-600 dark:text-red-400";
  return "";
}

export function formatSignedAmount(amount: string | number): string {
  const value = Number(amount);
  const str = String(amount);
  if (value > 0 && !str.startsWith("+")) return `+${str}`;
  return str;
}

const AMOUNT_PART = /^(\d+([.,]\d*)?|[.,]\d+)$/;

/** Characters allowed while typing a sum of amounts such as "1500 + 2000.50". */
export function sanitizeAmountExpression(value: string): string {
  return value.replaceAll(/[^\d.,+\s]/g, "");
}

/**
 * Adds up amounts typed as "1500 + 2000 + 500". Returns the total (2 decimals), or null when the text is empty
 * or any part is not a plain positive number, so a half-typed sum never turns into a wrong amount.
 */
export function sumAmounts(expression: string): number | null {
  const parts = expression.split("+").map((part) => part.trim());
  if (parts.some((part) => !AMOUNT_PART.test(part))) return null;
  const total = parts.reduce((sum, part) => sum + Number(part.replace(",", ".")), 0);
  return Math.round(total * 100) / 100;
}

export function hasMultipleAmounts(expression: string): boolean {
  return expression.includes("+");
}
