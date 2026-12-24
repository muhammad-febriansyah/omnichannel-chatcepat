"use client";

import { useTransition } from "react";
import { setLang } from "@/lib/i18n/actions";
import { useLang, useT } from "@/components/i18n-provider";
import { cn } from "@/lib/utils";
import type { Lang } from "@/lib/i18n/core";

// Inline SVG flags: emoji flags render as plain letters on Windows.
export function FlagID({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 3 2" className={className} aria-hidden>
      <rect width="3" height="1" fill="#E70011" />
      <rect y="1" width="3" height="1" fill="#FFFFFF" />
    </svg>
  );
}

export function FlagGB({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <clipPath id="flag-gb-clip">
        <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
      </clipPath>
      <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#FFFFFF" strokeWidth="6" />
      <path d="M0,0 L60,30 M60,0 L0,30" clipPath="url(#flag-gb-clip)" stroke="#C8102E" strokeWidth="4" />
      <path d="M30,0 v30 M0,15 h60" stroke="#FFFFFF" strokeWidth="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
    </svg>
  );
}

const OPTIONS: { value: Lang; label: string; name: string; Flag: typeof FlagID }[] = [
  { value: "id", label: "ID", name: "Bahasa Indonesia", Flag: FlagID },
  { value: "en", label: "EN", name: "English", Flag: FlagGB },
];

// ID / EN toggle with flags. The choice lives in a cookie, so it follows the user across pages.
export function LanguageSwitcher({ className }: { className?: string }) {
  const lang = useLang();
  const t = useT();
  const [pending, start] = useTransition();

  return (
    <div
      role="group"
      aria-label={t("Bahasa")}
      className={cn(
        "flex h-9 items-center gap-0.5 rounded-lg border border-border bg-background p-0.5",
        pending && "opacity-60",
        className,
      )}
    >
      {OPTIONS.map(({ value, label, name, Flag }) => {
        const active = lang === value;
        return (
          <button
            key={value}
            type="button"
            disabled={pending}
            aria-pressed={active}
            aria-label={name}
            title={name}
            onClick={() => {
              if (!active) start(() => setLang(value));
            }}
            className={cn(
              "flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-semibold tracking-wide transition-colors",
              active ? "bg-muted text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Flag className={cn("h-3.5 w-5 shrink-0 rounded-[2px] ring-1 ring-black/10", !active && "opacity-60")} />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
