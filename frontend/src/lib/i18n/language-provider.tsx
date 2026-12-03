"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { translations, type Language } from "./translations";
import {
  LANGUAGE_STORAGE_KEY as STORAGE_KEY,
  detectDefaultLanguage,
  getByPath,
  interpolate,
  isLanguage,
  type TranslateParams,
} from "./translate";

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: string, params?: TranslateParams) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const [language, setLanguage] = useState<Language>("en");

  // The saved language lives in localStorage, which the server cannot read. It is applied after hydration, never during
  // render, so the first client render matches the server HTML.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      setLanguage(isLanguage(stored) ? stored : detectDefaultLanguage());
    } catch {
      setLanguage(detectDefaultLanguage());
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [setLanguage]);

  const setLanguageWithPersist = useCallback((next: Language) => {
    setLanguage(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // localStorage unavailable (private browsing, etc.) — language just won't persist
    }
  }, [setLanguage]);

  const t = useCallback(
    (key: string, params?: TranslateParams) => {
      const template = getByPath(translations[language], key);
      return typeof template === "string" ? interpolate(template, params) : key;
    },
    [language]
  );

  const contextValue = useMemo(
    () => ({ language, setLanguage: setLanguageWithPersist, t }),
    [language, setLanguageWithPersist, t]
  );

  return (
    <LanguageContext.Provider value={contextValue}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within a LanguageProvider");
  return ctx;
}
