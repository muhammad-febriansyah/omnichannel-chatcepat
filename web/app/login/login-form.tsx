"use client";

import { errorMessage } from "@/lib/action-error";
import { useState, useTransition } from "react";
import Link from "next/link";
import { LogIn } from "lucide-react";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { login } from "@/lib/actions";
import { AuthField, AuthShell, AuthSubmit, authLink, useAuthLang, type AuthBrand } from "@/components/auth/auth-shell";
import { cn } from "@/lib/utils";

const TX = {
  ID: {
    headline: "Satu inbox untuk semua pelanggan",
    title: "Masuk ke {brand}",
    subtitle: "Lanjutkan percakapan dengan pelanggan Anda.",
    email: "Email",
    emailPh: "nama@email.com",
    password: "Password",
    pwPh: "Masukkan password",
    forgot: "Lupa password?",
    remember: "Ingat saya selama 30 hari",
    submit: "Masuk",
    help: "Ada kendala masuk? Tulis ke",
    noAccount: "Belum punya akun?",
    signup: "Daftar gratis",
    errEmail: "Mohon masukkan email yang valid",
    errPw: "Password minimal 6 karakter",
  },
  EN: {
    headline: "One inbox for all your customers",
    title: "Sign in to {brand}",
    subtitle: "Pick up the conversation with your customers.",
    email: "Email",
    emailPh: "name@email.com",
    password: "Password",
    pwPh: "Enter your password",
    forgot: "Forgot password?",
    remember: "Remember me for 30 days",
    submit: "Sign in",
    help: "Trouble signing in? Email",
    noAccount: "Don't have an account?",
    signup: "Sign up free",
    errEmail: "Please enter a valid email",
    errPw: "Password must be at least 6 characters",
  },
} as const;

export default function LoginForm({
  logoUrl,
  siteName,
  contactEmail,
  initialLang,
}: AuthBrand) {
  const [lang, setLang] = useAuthLang(initialLang);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<{ email?: "errEmail"; password?: "errPw" }>({});
  const [shake, setShake] = useState(false);
  const [pending, start] = useTransition();
  const t = TX[lang];
  // Nama brand dari pengaturan website (platform_settings).
  const brand = (siteName || "ChatCepat").trim();

  function validate() {
    const e: { email?: "errEmail"; password?: "errPw" } = {};
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = "errEmail";
    if (!pw || pw.length < 6) e.password = "errPw";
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
        const res = await login(email, pw);
        // Sukses → login() redirect (lempar NEXT_REDIRECT, ditangani Next).
        // Gagal auth → res.error berisi pesan yang aman ditampilkan.
        if (res?.error) {
          gooeyToast.error(res.error);
          setShake(true);
          setTimeout(() => setShake(false), 450);
        }
      } catch (err) {
        const msg = errorMessage(err) ?? "Gagal masuk";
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
      title={t.title.replace("{brand}", brand)}
      subtitle={t.subtitle}
      shake={shake}
      onSubmit={submit}
    >
      <AuthField
        id="email"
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
        label={t.password}
        labelEnd={
          <Link href="/forgot-password" className={authLink}>
            {t.forgot}
          </Link>
        }
        lang={lang}
        type="password"
        autoComplete="current-password"
        placeholder={t.pwPh}
        value={pw}
        onChange={(e) => {
          setPw(e.target.value);
          if (errors.password) setErrors((s) => ({ ...s, password: undefined }));
        }}
        error={errors.password && t[errors.password]}
      />

      <label className="flex min-h-7 cursor-pointer select-none items-center gap-2.5 text-sm text-muted-foreground">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
          className="size-[18px] accent-brand-blue"
        />
        {t.remember}
      </label>

      <AuthSubmit pending={pending} icon={<LogIn className="size-5" />}>
        {t.submit}
      </AuthSubmit>

      <p className="text-[15px] text-muted-foreground">
        {t.noAccount}{" "}
        <Link href="/register" className={cn(authLink, "font-semibold")}>
          {t.signup}
        </Link>
      </p>
    </AuthShell>
  );
}
