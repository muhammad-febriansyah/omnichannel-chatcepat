import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { platformSettings } from "@/lib/db/schema";
import { requireSession } from "@/lib/session";
import { readPlatformWebSettings, siteBaseUrl } from "@/lib/web-settings-server";
import { PageHeader } from "@/components/app/page-header";
import { PlatformSettingsForm } from "@/components/app/platform-settings/platform-settings-form";

export const metadata = { title: "Pengaturan Website" };

// Waktu simpan terakhir, tampil WIB (DB simpan UTC).
function formatWib(iso: string | undefined): string | null {
  if (!iso) return null;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));
}

export default async function PlatformSettingsPage() {
  const session = await requireSession();
  if (!session.isPlatformAdmin) notFound();

  // Baca langsung (tanpa cache) supaya form selalu menampilkan data terbaru.
  const [initial, row] = await Promise.all([
    readPlatformWebSettings(),
    db.query.platformSettings.findFirst({ where: eq(platformSettings.id, 1), columns: { updatedAt: true } }).catch(() => undefined),
  ]);

  return (
    <div className="p-6 sm:p-8">
      <PageHeader
        title="Pengaturan Website"
        description="Branding situs publik ChatCepat: logo, SEO, kontak, peta, dan sosial media. Berlaku di landing, login, daftar, dan halaman legal."
      />
      <PlatformSettingsForm initial={initial} baseUrl={siteBaseUrl()} updatedLabel={formatWib(row?.updatedAt)} />
    </div>
  );
}
