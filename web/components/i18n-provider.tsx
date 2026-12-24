"use client";

import { createContext, useContext, useEffect, useMemo } from "react";
import { makeT, type Lang, type TFn } from "@/lib/i18n/core";

const LangContext = createContext<Lang>("id");

export function I18nProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  // The root <html lang> is static; keep it in step with the chosen language.
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useLang(): Lang {
  return useContext(LangContext);
}

// Client components: const t = useT();
export function useT(): TFn {
  const lang = useLang();
  return useMemo(() => makeT(lang), [lang]);
}
