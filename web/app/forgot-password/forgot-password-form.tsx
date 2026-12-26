"use client";

import { errorMessage } from "@/lib/action-error";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import { requestPasswordReset } from "@/lib/actions";
import { AuthBackToLogin, AuthField, AuthNotice, AuthShell, AuthSubmit, useAuthLang, type AuthBrand } from "@/components/auth/auth-shell";

const TX = {
  ID: {
    headline: "Satu inbox untuk semua pelanggan",
    title: "Lupa password?",
    subtitle: "Masukkan email akun Anda. Kami kirim link untuk membuat password baru.",
    email: "Email",
    emailPh: "nama@email.com",
    submit: "Kirim link reset",
    sent: "Jika email terdaftar, link reset password dikirim ke email tersebut. Link berlaku 30 menit.",
    back: "Kembali ke login",
    help: "Butuh bantuan? Tulis ke",
    errEmail: "Mohon masukkan email yang valid",
    errFailed: "Permintaan reset password gagal",
  },
  EN: {
    headline: "One inbox for all your customers",
    title: "Forgot your password?",
    subtitle: "Enter your account email. We'll send a link to create a new password.",
    email: "Email",
    emailPh: "name@email.com",
    submit: "Send reset link",
    sent: "If the email is registered, a reset link has been sent to it. The link is valid for 30 minutes.",
    back: "Back to sign in",
    help: "Need help? Email",
    errEmail: "Please enter a valid email",
    errFailed: "The password reset request failed",
  },
} as const;

export default function ForgotPasswordForm({ initialLang, ...brand }: AuthBrand) {
  const [lang, setLang] = useAuthLang(initialLang);
  const [email, setEmail] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [sent, setSent] = useState(false);
  const [resetLink, setResetLink] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const t = TX[lang];

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setSent(false);
    setResetLink("");
    const bad = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    setInvalid(bad);
    if (bad) return;
    start(async () => {
      try {
        const result = await requestPasswordReset(email);
        setSent(true);
        if (result.resetToken) setResetLink(`/reset-password?token=${encodeURIComponent(result.resetToken)}`);
      } catch (cause) {
        setError(errorMessage(cause) ?? t.errFailed);
      }
    });
  }

  return (
    <AuthShell {...brand} lang={lang} onLangChange={setLang} help={t.help} headline={t.headline} title={t.title} subtitle={t.subtitle} onSubmit={submit}>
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
          setInvalid(false);
        }}
        error={invalid ? t.errEmail : undefined}
      />

      {error && <AuthNotice tone="error">{error}</AuthNotice>}
      {sent && (
        <AuthNotice tone="success">
          <p>{t.sent}</p>
          {resetLink && (
            <Link href={resetLink} className="mt-1 inline-block font-semibold underline">
              Development: buka link reset
            </Link>
          )}
        </AuthNotice>
      )}

      <AuthSubmit pending={pending} icon={<Send className="size-5" />}>
        {t.submit}
      </AuthSubmit>
      <AuthBackToLogin>{t.back}</AuthBackToLogin>
    </AuthShell>
  );
}
