"use client";

/* Page frame and form parts shared by login, register, forgot and reset password. */
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label, Req } from "@/components/ui/label";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { BrandLogo } from "@/components/app/brand-logo";
import { FlagGB, FlagID } from "@/components/app/language-switcher";
import { InboxShowcase } from "@/components/auth/inbox-showcase";
import { setLang as saveLang } from "@/lib/i18n/actions";
import { cn } from "@/lib/utils";

export type AuthLang = "ID" | "EN";

const authFocusRing = "outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
export const authLink = cn("rounded text-brand-blue hover:underline", authFocusRing);
export const authButton = buttonVariants({ size: "lg", className: "w-full" }); // for links that look like the submit button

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
    // data-panel: same colors and field shape as the signed-in panel (globals.css).
    <div data-panel className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,43fr)_minmax(0,57fr)]">
      <section className="flex min-w-0 flex-col gap-8 px-4 py-6 sm:px-8 xl:px-12">
        <header className="flex items-center justify-between gap-4">
          <BrandLogo logoUrl={logoUrl} siteName={siteName} variant="dark" size={34} />
          <div className="flex items-center gap-0.5 rounded-full bg-card p-1">
            {([["ID", FlagID], ["EN", FlagGB]] as const).map(([l, Flag]) => (
              <button
                key={l}
                type="button"
                onClick={() => onLangChange(l)}
                aria-pressed={lang === l}
                aria-label={l === "ID" ? "Bahasa Indonesia" : "English"}
                className={cn(
                  "flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors",
                  authFocusRing,
                  lang === l ? "bg-field text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Flag className={cn("h-3.5 w-5 shrink-0 rounded-[2px] ring-1 ring-black/10", lang !== l && "opacity-60")} />
                {l}
              </button>
            ))}
          </div>
        </header>

        <form onSubmit={onSubmit} noValidate className={cn("m-auto flex w-full max-w-[460px] flex-col gap-5 rounded-[16px] bg-card p-6 sm:p-8", shake && "animate-shake")}>
          <div className="mb-1">
            <h1 className="text-balance text-2xl font-bold tracking-tight text-foreground sm:text-[28px] sm:leading-9">{title}</h1>
            <p className="mt-1 text-balance text-sm text-muted-foreground">{subtitle}</p>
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
        <Label htmlFor={id} className="gap-1 text-foreground">
          {label} {required && <Req />}
        </Label>
        {labelEnd}
      </div>
      <div className="relative">
        <Input
          id={id}
          type={isPassword && show ? "text" : type}
          aria-required={required}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(isPassword && "pr-12", className)}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={`${toggle} password`}
            title={`${toggle} password`}
            className={cn("absolute inset-y-0 right-0 grid w-11 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground", authFocusRing)}
          >
            {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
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
    <Button type="submit" size="lg" disabled={pending} className="w-full">
      {pending ? <Loader2 className="size-5 animate-spin" /> : icon}
      {children}
    </Button>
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
    <Link href="/login" className={cn(authLink, "inline-flex items-center gap-2 self-start text-sm font-semibold")}>
      <ArrowLeft className="size-4" /> {children}
    </Link>
  );
}
