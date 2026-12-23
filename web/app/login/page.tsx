import { getPublicWebSettings } from "@/lib/web-settings-server";
import LoginForm from "./login-form";
import { getLang } from "@/lib/i18n/server";

export default async function LoginPage() {
  const [ws, lang] = await Promise.all([getPublicWebSettings(), getLang()]);
  return (
    <LoginForm
      logoUrl={ws.logoUrl}
      siteName={ws.siteName}
      contactEmail={ws.contact.email}
      initialLang={lang === "en" ? "EN" : "ID"}
    />
  );
}
