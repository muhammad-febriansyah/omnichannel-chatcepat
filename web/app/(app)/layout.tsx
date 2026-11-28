import { AppShell } from "@/components/app/app-shell";
import { I18nProvider } from "@/components/i18n-provider";
import { getLang } from "@/lib/i18n/server";
import { PlanExpiryBanner } from "@/components/app/plan-expiry-banner";
import { requireSession } from "@/lib/session";
import { getSidebarStats } from "@/lib/sidebar-stats";
import { getPublicWebSettings, getWebSettingsByTenant } from "@/lib/web-settings-server";
import { listTenants } from "@/lib/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const stats = await getSidebarStats(session.tenantId);
  // Kontak "Hubungi Admin" (footer sidebar) diambil dari web_settings tenant (DB).
  let support: { whatsapp?: string; phone?: string; email?: string } | undefined;
  let logoUrl: string | undefined;
  let siteName: string | undefined;
  if (session.tenantId) {
    const ws = await getWebSettingsByTenant(session.tenantId);
    support = { whatsapp: ws.social.whatsapp, phone: ws.contact.phone, email: ws.contact.email };
    logoUrl = ws.logoUrl || undefined;
    siteName = ws.siteName || undefined;
  }
  // Tenant belum upload logo sendiri → pakai logo platform (sama seperti halaman login),
  // bukan placeholder bulan. Tenant bisa override dgn logo sendiri via web_settings.
  if (!logoUrl) {
    const pub = await getPublicWebSettings();
    logoUrl = pub.logoUrl || undefined;
  }
  // admin platform: daftar tenant untuk switcher topbar (god-mode).
  const tenants = session.isPlatformAdmin ? await listTenants() : undefined;
  const lang = await getLang();
  return (
    <I18nProvider lang={lang}>
    <AppShell
      session={session}
      workspaceName={session.tenantName ?? undefined}
      stats={stats}
      support={support}
      logoUrl={logoUrl}
      siteName={siteName}
      tenants={tenants}
      banner={
        <PlanExpiryBanner expiresAt={session.planExpiresAt} expired={session.planExpired} now={session.evaluatedAt} trial={session.planTrial} />
      }
    >
      {children}
    </AppShell>
    </I18nProvider>
  );
}
