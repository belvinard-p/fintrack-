import { translations, type Language } from "./translations";

export type TranslateParams = Record<string, string | number>;

export const LANGUAGE_STORAGE_KEY = "fintrack-language";

export function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "fr";
}

export function detectDefaultLanguage(): Language {
  if (typeof navigator === "undefined") return "en";
  return navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
}

export function getByPath(source: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (acc, key) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[key] : undefined),
      source
    );
}

export function interpolate(template: string, params?: TranslateParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    params[key] !== undefined ? String(params[key]) : match
  );
}

/** The language the user picked (saved in localStorage), for code that runs outside React components. */
export function readStoredLanguage(): Language {
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return isLanguage(stored) ? stored : detectDefaultLanguage();
  } catch {
    return detectDefaultLanguage();
  }
}

/** Translates a key in the user's current language, without needing the React context. */
export function translateNow(key: string, params?: TranslateParams): string | null {
  const template = getByPath(translations[readStoredLanguage()], key);
  return typeof template === "string" ? interpolate(template, params) : null;
}
