import Link from "next/link";
import { eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { tenants } from "@/lib/db/schema";
import { requirePageAbility } from "@/lib/session";
import { normalizeWebSettings, tenantWebDefaults } from "@/lib/web-settings";
import { WebSettingsForm } from "@/components/app/web-settings-form";
import { T } from "@/components/t";

export default async function WebSettingsPage() {
  const session = await requirePageAbility("billing.tenant");
  let raw: unknown = undefined;
  let tenantName = session.tenantName ?? "Workspace";
  if (session.tenantId) {
    try {
      const t = await db.query.tenants.findFirst({ where: eq(tenants.id, session.tenantId) });
      raw = (t?.settings as Record<string, unknown> | undefined)?.web_settings;
      tenantName = t?.name ?? tenantName;
    } catch {
      /* pakai default tenant */
    }
  }
  // Default = nama tenant, bukan branding ChatCepat (platform).
  const initial = normalizeWebSettings(raw, tenantWebDefaults(tenantName));

  return (
    <div className="p-6">
      <Link
        href="/settings"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> <T>Kembali ke Pengaturan</T>
      </Link>
      <div className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight">Pengaturan Website</h1>
        <p className="text-sm text-muted-foreground">Logo, SEO, sosial media, dan info kontak publik.</p>
      </div>
      <WebSettingsForm initial={initial} />
    </div>
  );
}
