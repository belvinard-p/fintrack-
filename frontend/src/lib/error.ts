import { translateNow } from "@/lib/i18n/translate";

interface FastApiValidationError {
  type?: string;
  loc?: (string | number)[];
  msg: string;
  input?: unknown;
}

function isValidationErrorArray(detail: unknown): detail is FastApiValidationError[] {
  return (
    Array.isArray(detail) &&
    detail.length > 0 &&
    detail.every((item) => item && typeof item === "object" && typeof item.msg === "string")
  );
}

interface CodedError {
  code: string;
  message?: string;
  params?: Record<string, string | number>;
}

function isCodedError(detail: unknown): detail is CodedError {
  return !!detail && typeof detail === "object" && typeof (detail as CodedError).code === "string";
}

export function extractErrorMessage(err: unknown, fallback: string): string {
  const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;

  if (typeof detail === "string") {
    return detail;
  }

  // Coded errors ({ code, message, params }) are shown in the user's language; "message" is the English fallback.
  if (isCodedError(detail)) {
    const translated = translateNow(`apiErrors.${detail.code}`, detail.params);
    return translated ?? detail.message ?? fallback;
  }

  if (isValidationErrorArray(detail)) {
    return detail.map((item) => item.msg.replace(/^Value error,\s*/, "")).join(" ");
  }

  return fallback;
}
