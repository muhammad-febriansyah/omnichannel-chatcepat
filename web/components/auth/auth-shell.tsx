"use client";

/* Page frame and form parts shared by login, register, forgot and reset password. */
import { useState } from "react";
import { Req } from "@/components/ui/label";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { BrandLogo } from "@/components/app/brand-logo";
import { FlagGB, FlagID } from "@/components/app/language-switcher";
import { InboxShowcase } from "@/components/auth/inbox-showcase";
import { setLang as saveLang } from "@/lib/i18n/actions";
import { cn } from "@/lib/utils";

export type AuthLang = "ID" | "EN";

export const authFocusRing = "outline-none focus-visible:ring-3 focus-visible:ring-ring";
export const authLink = cn("rounded text-brand-blue hover:underline", authFocusRing);
export const authButton = cn(
  "flex h-[54px] items-center justify-center gap-2 rounded-xl bg-brand-blue text-base font-semibold text-white transition-colors hover:bg-[#1b37d6] disabled:cursor-progress disabled:opacity-80",
  authFocusRing,
);

/** Brand data every auth page passes from the server. */
export type AuthBrand = { logoUrl?: string | null; siteName?: string | null; contactEmail?: string | null; initialLang?: AuthLang };

// The choice also sets the dashboard language (cookie), so it carries over between pages and after sign-in.
export function useAuthLang(initialLang: AuthLang = "ID") {
  const [lang, setLangState] = useState<AuthLang>(initialLang);
  function setLang(l: AuthLang) {
    setLangState(l);
    void saveLang(l === "EN" ? "en" : "id");
  }
  return [lang, setLang] as const;
}

const TX = {
  ID: { show: "Tampilkan", hide: "Sembunyikan" },
  EN: { show: "Show", hide: "Hide" },
} as const;

export function AuthShell({
  lang,
  onLangChange,
  logoUrl,
  siteName,
  contactEmail,
  help,
  headline,
  title,
  subtitle,
  shake,
  onSubmit,
  children,
}: {
  lang: AuthLang;
  onLangChange: (lang: AuthLang) => void;
  logoUrl?: string | null;
  siteName?: string | null;
  contactEmail?: string | null;
  help: string;
  headline: string;
  title: string;
  subtitle: string;
  shake?: boolean;
  onSubmit: (ev: React.FormEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-dvh bg-card lg:grid-cols-[minmax(0,43fr)_minmax(0,57fr)]">
      <section className="flex min-w-0 flex-col gap-10 px-5 py-8 sm:px-10 xl:px-14">
        <header className="flex items-center justify-between gap-4">
          <BrandLogo logoUrl={logoUrl} siteName={siteName} variant="dark" size={34} />
          <div className="flex gap-1">
            {([["ID", FlagID], ["EN", FlagGB]] as const).map(([l, Flag]) => (
              <button
                key={l}
                type="button"
                onClick={() => onLangChange(l)}
                aria-pressed={lang === l}
                aria-label={l === "ID" ? "Bahasa Indonesia" : "English"}
                className={cn(
                  "flex h-11 items-center gap-1.5 rounded-[10px] px-2 text-sm sm:gap-2 sm:px-3 transition-colors",
                  authFocusRing,
                  lang === l ? "bg-accent font-semibold text-foreground" : "font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                <Flag className={cn("h-3.5 w-5 shrink-0 rounded-[2px] ring-1 ring-black/10", lang !== l && "opacity-60")} />
                {l}
              </button>
            ))}
          </div>
        </header>

        <form onSubmit={onSubmit} noValidate className={cn("m-auto flex w-full max-w-[392px] flex-col gap-[22px]", shake && "animate-shake")}>
          <div className="mb-2.5">
            <h1 className="text-balance text-[clamp(29px,8vw,34px)] font-semibold leading-tight tracking-tight text-foreground">{title}</h1>
            <p className="mt-2 text-balance text-[15px] text-muted-foreground">{subtitle}</p>
          </div>
          {children}
        </form>

        {contactEmail && (
          <p className="text-[13px] text-muted-foreground">
            {help}{" "}
            <a href={`mailto:${contactEmail}`} className={authLink}>
              {contactEmail}
            </a>
          </p>
        )}
      </section>

      <InboxShowcase headline={headline} lang={lang} />
    </div>
  );
}

export function AuthField({
  id,
  label,
  labelEnd,
  error,
  lang,
  type,
  className,
  required,
  ...props
}: Omit<React.ComponentProps<"input">, "id"> & {
  id: string;
  label: React.ReactNode;
  labelEnd?: React.ReactNode;
  error?: string;
  lang: AuthLang;
}) {
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  const toggle = show ? TX[lang].hide : TX[lang].show;
  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-baseline justify-between gap-3 text-sm font-medium">
        <label htmlFor={id} className="text-foreground">
          {label} {required && <Req />}
        </label>
        {labelEnd}
      </div>
      <div
        className={cn(
          "flex items-center rounded-xl border-[1.5px] bg-card transition-shadow",
          error
            ? "border-danger focus-within:shadow-[0_0_0_4px_rgba(239,68,68,0.12)]"
            : "border-[#cdd4ea] focus-within:border-brand-blue focus-within:shadow-[0_0_0_4px_#dfe5ff]",
        )}
      >
        <input
          id={id}
          type={isPassword && show ? "text" : type}
          aria-required={required}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(
            "h-[52px] min-w-0 flex-1 rounded-xl bg-transparent px-4 text-base text-foreground outline-none placeholder:text-muted-foreground",
            className,
          )}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={`${toggle} password`}
            title={`${toggle} password`}
            className={cn("mr-1 grid size-11 shrink-0 place-items-center rounded-[9px] text-muted-foreground transition-colors hover:text-foreground", authFocusRing)}
          >
            {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-red-700">
          <AlertCircle className="size-3.5 shrink-0" /> {error}
        </p>
      )}
    </div>
  );
}

export function AuthSubmit({ pending, icon, children }: { pending: boolean; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button type="submit" disabled={pending} className={authButton}>
      {pending ? <Loader2 className="size-5 animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function AuthNotice({ tone, children }: { tone: "success" | "error"; children: React.ReactNode }) {
  const ok = tone === "success";
  const Icon = ok ? CheckCircle2 : AlertCircle;
  return (
    <div
      role={ok ? "status" : "alert"}
      className={cn("flex gap-2.5 rounded-xl px-4 py-3 text-sm", ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function AuthBackToLogin({ children }: { children: React.ReactNode }) {
  return (
    <Link href="/login" className={cn(authLink, "inline-flex items-center gap-2 self-start text-[15px] font-semibold")}>
      <ArrowLeft className="size-4" /> {children}
    </Link>
  );
}
