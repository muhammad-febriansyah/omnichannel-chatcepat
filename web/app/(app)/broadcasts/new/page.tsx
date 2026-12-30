import { ArrowLeft } from "lucide-react";
import { ActionLink } from "@/components/app/action-link";
import { BroadcastTemplates } from "@/components/app/flow-templates-gallery";
import { PageHeader } from "@/components/app/page-header";
import { allowedFlowNodes, requirePageFeature } from "@/lib/entitlements";
import { getT } from "@/lib/i18n/server";
import { requirePageAbility } from "@/lib/session";

export default async function NewBroadcastPage() {
  const session = await requirePageAbility("broadcast.manage");
  await requirePageFeature(session, "/broadcasts", "broadcast");
  const t = await getT();
  return (
    <div className="p-6">
      <ActionLink href="/broadcasts" variant="ghost" size="sm" className="-ml-4 mb-4 text-muted-foreground">
        <ArrowLeft className="size-4" /> {t("Kembali")}
      </ActionLink>
      <PageHeader
        title={t("Broadcast Baru")}
        description={t("Pilih template, lalu atur akun pengirim, penerima, dan jadwal di editor.")}
      />
      <BroadcastTemplates allowedNodes={await allowedFlowNodes(session)} />
    </div>
  );
}
