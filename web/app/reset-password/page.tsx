import { getPublicWebSettings } from "@/lib/web-settings-server";
import { getLang } from "@/lib/i18n/server";
import ResetPasswordForm from "./reset-password-form";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const [ws, lang, params] = await Promise.all([getPublicWebSettings(), getLang(), searchParams]);
  return (
    <ResetPasswordForm
      token={params.token ?? ""}
      logoUrl={ws.logoUrl}
      siteName={ws.siteName}
      contactEmail={ws.contact.email}
      initialLang={lang === "en" ? "EN" : "ID"}
    />
  );
}
