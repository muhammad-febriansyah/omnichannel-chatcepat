"use client";

import { errorMessage } from "@/lib/action-error";
import { useState, useTransition } from "react";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { register } from "@/lib/actions";
import { AuthField, AuthShell, AuthSubmit, authLink, useAuthLang, type AuthBrand } from "@/components/auth/auth-shell";
import { cn } from "@/lib/utils";

const TX = {
  ID: {
    headline: "Mulai layani pelanggan hari ini",
    title: "Buat akun gratis",
    subtitle: "Semua fitur Pro gratis 14 hari, tanpa kartu kredit.",
    business: "Nama bisnis",
    businessPh: "Toko Maju Jaya",
    name: "Nama lengkap",
    namePh: "Nama Anda",
    email: "Email",
    emailPh: "nama@email.com",
    password: "Password",
    pwPh: "Minimal 8 karakter",
    referral: "Kode referral",
    optional: "(opsional)",
    referralPh: "Contoh: TOKOBUDI",
    submit: "Daftar gratis",
    help: "Butuh bantuan? Tulis ke",
    haveAccount: "Sudah punya akun?",
    signin: "Masuk",
    errBusiness: "Nama bisnis wajib diisi",
    errName: "Nama lengkap wajib diisi",
    errEmail: "Mohon masukkan email yang valid",
    errPw: "Password minimal 8 karakter",
  },
  EN: {
    headline: "Start serving customers today",
    title: "Create a free account",
    subtitle: "All Pro features free for 14 days, no credit card.",
    business: "Business name",
    businessPh: "Acme Store",
    name: "Full name",
    namePh: "Your name",
    email: "Email",
    emailPh: "name@email.com",
    password: "Password",
    pwPh: "At least 8 characters",
    referral: "Referral code",
    optional: "(optional)",
    referralPh: "e.g. TOKOBUDI",
    submit: "Sign up free",
    help: "Need help? Email",
    haveAccount: "Already have an account?",
    signin: "Sign in",
    errBusiness: "Business name is required",
    errName: "Full name is required",
    errEmail: "Please enter a valid email",
    errPw: "Password must be at least 8 characters",
  },
} as const;

// Error keys, not texts: messages follow the language switch.
type Errors = { business?: "errBusiness"; name?: "errName"; email?: "errEmail"; password?: "errPw" };

export default function RegisterForm({
  logoUrl,
  siteName,
  contactEmail,
  referralCode = "",
  initialLang,
}: AuthBrand & { referralCode?: string }) {
  const [lang, setLang] = useAuthLang(initialLang);
  const [business, setBusiness] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [ref, setRef] = useState(referralCode);
  const [errors, setErrors] = useState<Errors>({});
  const [shake, setShake] = useState(false);
  const [pending, start] = useTransition();
  const t = TX[lang];

  function validate() {
    const e: Errors = {};
    if (!business.trim()) e.business = "errBusiness";
    if (!name.trim()) e.name = "errName";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = "errEmail";
    if (!pw || pw.length < 8) e.password = "errPw";
    return e;
  }

  function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      setShake(true);
      setTimeout(() => setShake(false), 450);
      return;
    }
    start(async () => {
      try {
        await register({ business, name, email, password: pw, referralCode: ref });
      } catch (err) {
        const msg = errorMessage(err) ?? "Gagal mendaftar";
        if (!msg.includes("NEXT_REDIRECT")) gooeyToast.error(msg);
      }
    });
  }

  return (
    <AuthShell
      lang={lang}
      onLangChange={setLang}
      logoUrl={logoUrl}
      siteName={siteName}
      contactEmail={contactEmail}
      help={t.help}
      headline={t.headline}
      title={t.title}
      subtitle={t.subtitle}
      shake={shake}
      onSubmit={submit}
    >
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
        <AuthField
          id="business"
          required
          label={t.business}
          lang={lang}
          autoComplete="organization"
          placeholder={t.businessPh}
          value={business}
          onChange={(e) => {
            setBusiness(e.target.value);
            if (errors.business) setErrors((s) => ({ ...s, business: undefined }));
          }}
          error={errors.business && t[errors.business]}
        />
        <AuthField
          id="name"
          required
          label={t.name}
          lang={lang}
          autoComplete="name"
          placeholder={t.namePh}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (errors.name) setErrors((s) => ({ ...s, name: undefined }));
          }}
          error={errors.name && t[errors.name]}
        />
      </div>
      <AuthField
        id="email"
        required
        label={t.email}
        lang={lang}
        type="email"
        autoComplete="email"
        placeholder={t.emailPh}
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          if (errors.email) setErrors((s) => ({ ...s, email: undefined }));
        }}
        error={errors.email && t[errors.email]}
      />
      <AuthField
        id="password"
        required
        label={t.password}
        lang={lang}
        type="password"
        autoComplete="new-password"
        placeholder={t.pwPh}
        value={pw}
        onChange={(e) => {
          setPw(e.target.value);
          if (errors.password) setErrors((s) => ({ ...s, password: undefined }));
        }}
        error={errors.password && t[errors.password]}
      />
      <AuthField
        id="referral"
        label={
          <>
            {t.referral} <span className="font-normal text-muted-foreground">{t.optional}</span>
          </>
        }
        lang={lang}
        autoComplete="off"
        placeholder={t.referralPh}
        value={ref}
        onChange={(e) => setRef(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20))}
      />

      <AuthSubmit pending={pending} icon={<UserPlus className="size-5" />}>
        {t.submit}
      </AuthSubmit>

      <p className="text-center text-sm text-muted-foreground">
        {t.haveAccount}{" "}
        <Link href="/login" className={cn(authLink, "font-semibold")}>
          {t.signin}
        </Link>
      </p>
    </AuthShell>
  );
}
