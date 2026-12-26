import { redirect } from "next/navigation";
import { AppShell } from "@/components/app/app-shell";
import { I18nProvider } from "@/components/i18n-provider";
import { getLang } from "@/lib/i18n/server";
import { requireSession } from "@/lib/session";
import { getSidebarStats } from "@/lib/sidebar-stats";
import { getPublicWebSettings, getWebSettingsByTenant } from "@/lib/web-settings-server";
import { supportLink } from "@/lib/web-settings";
import { listTenants } from "@/lib/actions";

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  // Hanya admin platform. client dilempar ke panel-nya (middleware juga enforce).
  if (session.role !== "admin") redirect("/dashboard");

  // Shell sama persis dgn panel tenant; tenant aktif = acting tenant admin.
  const stats = await getSidebarStats(session.tenantId);
  // Bantuan = tim platform, bukan kontak milik tenant.
  const pub = await getPublicWebSettings();
  let logoUrl: string | undefined;
  let siteName: string | undefined;
  if (session.tenantId) {
    const ws = await getWebSettingsByTenant(session.tenantId);
    logoUrl = ws.logoUrl || undefined;
    siteName = ws.siteName || undefined;
  }
  // Konsol platform: acting tenant sering tak punya logo → pakai branding platform
  // (public web settings, di-set di /admin/settings), bukan placeholder bulan.
  if (!logoUrl) logoUrl = pub.logoUrl || undefined;
  const tenants = await listTenants();

  const lang = await getLang();
  return (
    <I18nProvider lang={lang}>
    <AppShell
      session={session}
      workspaceName={session.tenantName ?? undefined}
      stats={stats}
      features={null}
      supportHref={supportLink(pub)}
      logoUrl={logoUrl}
      siteName={siteName}
      tenants={tenants}
    >
      {children}
    </AppShell>
    </I18nProvider>
  );
}
