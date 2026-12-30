import { and, asc, eq, inArray } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { ActionLink } from "@/components/app/action-link";
import { BroadcastForm } from "@/components/app/broadcast-form";
import { PageHeader } from "@/components/app/page-header";
import { loadBroadcastTemplates } from "@/lib/automation-data";
import { BROADCAST_CHANNEL_TYPES } from "@/lib/broadcast-flow";
import { db } from "@/lib/db";
import { channels, tags } from "@/lib/db/schema";
import { requirePageFeature } from "@/lib/entitlements";
import { getT } from "@/lib/i18n/server";
import { requirePageAbility } from "@/lib/session";

export default async function NewBroadcastPage() {
  const session = await requirePageAbility("broadcast.manage");
  await requirePageFeature(session, "/broadcasts", "broadcast");
  const t = await getT();
  const tenantId = session.tenantId;
  const [accounts, tagRows, templates] = tenantId
    ? await Promise.all([
        db.query.channels.findMany({
          where: and(eq(channels.tenantId, tenantId), eq(channels.status, "connected"), inArray(channels.type, BROADCAST_CHANNEL_TYPES as ("wa_official" | "wa_unofficial")[])),
          columns: { id: true, name: true, type: true },
          orderBy: [asc(channels.type), asc(channels.name)],
        }),
        db.query.tags.findMany({ where: eq(tags.tenantId, tenantId), columns: { name: true }, orderBy: [asc(tags.name)] }),
        loadBroadcastTemplates(tenantId),
      ])
    : [[], [], { templates: [], waiting: [], failed: false }];
  return (
    <div className="p-6">
      <ActionLink href="/broadcasts" variant="ghost" size="sm" className="-ml-4 mb-4 text-muted-foreground">
        <ArrowLeft className="size-4" /> {t("Kembali ke Riwayat Broadcast")}
      </ActionLink>
      <PageHeader title={t("Broadcast Baru")} description={t("Tulis pesan, pilih penerima, lalu kirim sekarang atau jadwalkan.")} />
      <BroadcastForm channels={accounts} tags={tagRows.map((x) => x.name)} {...templates} />
    </div>
  );
}
