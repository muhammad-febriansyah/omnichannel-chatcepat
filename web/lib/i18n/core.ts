// Dashboard i18n. Indonesian is the source language: UI code keeps writing the
// Indonesian text and wraps it in t(); the English dictionary maps that exact
// text to its translation. A string missing from the dictionary falls back to
// the Indonesian original, so untranslated text never renders blank.
import { EN } from "./en";

export type Lang = "id" | "en";
export const LANGS: Lang[] = ["id", "en"];
// Not "cc_lang": that older cookie was host-only, so a browser could hold both.
export const LANG_COOKIE = "cc_language";

export type TVars = Record<string, string | number>;
export type TFn = (text: string, vars?: TVars) => string;

export function parseLang(raw: string | undefined | null): Lang {
  return raw === "en" ? "en" : "id";
}

export function translate(lang: Lang, text: string, vars?: TVars): string {
  const out = lang === "en" ? (EN[text] ?? text) : text;
  if (!vars) return out;
  return out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

export function makeT(lang: Lang): TFn {
  return (text, vars) => translate(lang, text, vars);
}

// BCP 47 tag for Intl date / number formatting.
export function localeOf(lang: Lang): string {
  return lang === "en" ? "en-US" : "id-ID";
}
