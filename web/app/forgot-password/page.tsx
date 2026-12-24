import { getPublicWebSettings } from "@/lib/web-settings-server";
import { getLang } from "@/lib/i18n/server";
import ForgotPasswordForm from "./forgot-password-form";

export default async function ForgotPasswordPage() {
  const [ws, lang] = await Promise.all([getPublicWebSettings(), getLang()]);
  return (
    <ForgotPasswordForm
      logoUrl={ws.logoUrl}
      siteName={ws.siteName}
      contactEmail={ws.contact.email}
      initialLang={lang === "en" ? "EN" : "ID"}
    />
  );
}
