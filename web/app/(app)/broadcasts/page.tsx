import { Megaphone } from "lucide-react";
import { ActionLink } from "@/components/app/action-link";
import { BroadcastsTable } from "@/components/app/broadcasts-table";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { PlanLock } from "@/components/app/plan-lock";
import { PostRefresher } from "@/components/app/posting/post-tools";
import { Card, CardContent } from "@/components/ui/card";
import { loadBroadcastHistory } from "@/lib/automation-data";
import { hasFeature } from "@/lib/entitlements";
import { getT } from "@/lib/i18n/server";
import { requirePageAbility } from "@/lib/session";

export default async function BroadcastsPage() {
  const session = await requirePageAbility("broadcast.manage");
  const t = await getT();
  const description = t("Kirim pesan massal WhatsApp dan lihat hasil tiap pengiriman.");
  if (!(await hasFeature(session, "broadcast"))) {
    return <PlanLock title="Broadcast" feature="Broadcast" needs={["broadcast"]} description={description} />;
  }
  const history = session.tenantId ? await loadBroadcastHistory(session.tenantId) : [];
  const create = (
    <ActionLink href="/broadcasts/new">
      <Megaphone className="size-4" /> {t("Broadcast Baru")}
    </ActionLink>
  );
  return (
    <div className="p-6">
      {history.some((b) => b.live) && <PostRefresher />}
      <PageHeader title="Broadcast" description={description} actions={create} />
      <Card>
        <CardContent className="pt-6">
          {history.length ? (
            <BroadcastsTable rows={history} />
          ) : (
            <EmptyState
              icon={Megaphone}
              title={t("Belum ada broadcast")}
              description={t("Pilih penerima, tulis pesan, lalu kirim. Hasil tiap nomor muncul di sini.")}
              action={create}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
