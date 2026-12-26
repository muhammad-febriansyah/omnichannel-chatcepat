"use client";

import { errorMessage } from "@/lib/action-error";
import { useState, useTransition } from "react";
import Link from "next/link";
import { KeyRound, LogIn, Send } from "lucide-react";
import { resetPassword } from "@/lib/actions";
import {
  AuthBackToLogin,
  AuthField,
  AuthNotice,
  AuthShell,
  AuthSubmit,
  authButton,
  useAuthLang,
  type AuthBrand,
} from "@/components/auth/auth-shell";

const TX = {
  ID: {
    headline: "Satu inbox untuk semua pelanggan",
    title: "Buat password baru",
    subtitle: "Gunakan password minimal 8 karakter.",
    password: "Password baru",
    pwPh: "Minimal 8 karakter",
    confirm: "Konfirmasi password",
    confirmPh: "Ketik ulang password",
    submit: "Simpan password baru",
    done: "Password berhasil diubah. Silakan masuk dengan password baru.",
    signin: "Masuk",
    noToken: "Link reset tidak lengkap. Minta link baru, lalu buka dari email Anda.",
    newLink: "Minta link baru",
    back: "Kembali ke login",
    help: "Butuh bantuan? Tulis ke",
    errPw: "Password minimal 8 karakter",
    errConfirm: "Konfirmasi password tidak sama",
    errFailed: "Reset password gagal",
  },
  EN: {
    headline: "One inbox for all your customers",
    title: "Create a new password",
    subtitle: "Use at least 8 characters.",
    password: "New password",
    pwPh: "At least 8 characters",
    confirm: "Confirm password",
    confirmPh: "Type it again",
    submit: "Save new password",
    done: "Your password has been changed. Sign in with the new password.",
    signin: "Sign in",
    noToken: "This reset link is incomplete. Request a new one, then open it from your email.",
    newLink: "Request a new link",
    back: "Back to sign in",
    help: "Need help? Email",
    errPw: "Password must be at least 8 characters",
    errConfirm: "The passwords don't match",
    errFailed: "Password reset failed",
  },
} as const;

export default function ResetPasswordForm({ token, initialLang, ...brand }: AuthBrand & { token: string }) {
  const [lang, setLang] = useAuthLang(initialLang);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [errors, setErrors] = useState<{ password?: "errPw"; confirmation?: "errConfirm" }>({});
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const t = TX[lang];

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!token || done) return;
    setError("");
    const e: typeof errors = {};
    if (password.length < 8) e.password = "errPw";
    if (password !== confirmation) e.confirmation = "errConfirm";
    setErrors(e);
    if (Object.keys(e).length) return;
    start(async () => {
      try {
        await resetPassword(token, password);
        setDone(true);
      } catch (cause) {
        setError(errorMessage(cause) ?? t.errFailed);
      }
    });
  }

  return (
    <AuthShell {...brand} lang={lang} onLangChange={setLang} help={t.help} headline={t.headline} title={t.title} subtitle={t.subtitle} onSubmit={submit}>
      {done ? (
        <>
          <AuthNotice tone="success">{t.done}</AuthNotice>
          <Link href="/login" className={authButton}>
            <LogIn className="size-5" /> {t.signin}
          </Link>
        </>
      ) : !token ? (
        <>
          <AuthNotice tone="error">{t.noToken}</AuthNotice>
          <Link href="/forgot-password" className={authButton}>
            <Send className="size-5" /> {t.newLink}
          </Link>
          <AuthBackToLogin>{t.back}</AuthBackToLogin>
        </>
      ) : (
        <>
          <AuthField
            id="password"
            required
            label={t.password}
            lang={lang}
            type="password"
            autoComplete="new-password"
            placeholder={t.pwPh}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setErrors({});
            }}
            error={errors.password && t[errors.password]}
          />
          <AuthField
            id="confirmation"
            required
            label={t.confirm}
            lang={lang}
            type="password"
            autoComplete="new-password"
            placeholder={t.confirmPh}
            value={confirmation}
            onChange={(e) => {
              setConfirmation(e.target.value);
              setErrors((s) => ({ ...s, confirmation: undefined }));
            }}
            error={errors.confirmation && t[errors.confirmation]}
          />
          {error && <AuthNotice tone="error">{error}</AuthNotice>}
          <AuthSubmit pending={pending} icon={<KeyRound className="size-5" />}>
            {t.submit}
          </AuthSubmit>
          <AuthBackToLogin>{t.back}</AuthBackToLogin>
        </>
      )}
    </AuthShell>
  );
}
