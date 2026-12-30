import { decryptCreds } from "@/lib/channel-crypto";
import { getT } from "@/lib/i18n/server";
import { getWaDisplayName } from "@/lib/whatsapp";
import { StatusPill, type PillTone } from "./status-pill";
import { UseWaNameButton } from "./use-wa-name-button";

// Meta's review states worth showing; the others (NONE, AVAILABLE_WITHOUT_REVIEW, …) need no action.
const STATUS: Record<string, { label: string; tone: PillTone }> = {
  APPROVED: { label: "Disetujui", tone: "emerald" },
  PENDING_REVIEW: { label: "Ditinjau Meta", tone: "amber" },
  DECLINED: { label: "Ditolak Meta", tone: "red" },
};

/** The name customers see, read live from Meta: the channel name is ours and never follows it. */
export async function WaDisplayName({
  channel,
  canRename,
}: {
  channel: { id: string; name: string; externalId: string | null; credentials: unknown };
  canRename: boolean;
}) {
  const t = await getT();
  // Any failure (Meta down, expired or unreadable token) must not take the channel page down.
  const wa = await (async () => {
    const { access_token } = decryptCreds((channel.credentials ?? {}) as Record<string, unknown>);
    return getWaDisplayName(channel.externalId ?? "", String(access_token ?? ""));
  })().catch(() => null);
  if (!wa?.name) return <p className="text-xs text-muted-foreground">{t("Nama di WhatsApp gagal dimuat dari Meta")}</p>;

  const row = (label: string, name: string, status: string) => (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
      <span className="text-muted-foreground">{label}:</span>
      <span className="min-w-0 break-words font-medium text-foreground">{name}</span>
      {STATUS[status] && <StatusPill tone={STATUS[status].tone}>{t(STATUS[status].label)}</StatusPill>}
    </div>
  );
  return (
    <div className="space-y-1.5 text-xs">
      {row(t("Nama di WhatsApp"), wa.name, wa.status)}
      {wa.newName && wa.newName !== wa.name && row(t("Nama baru diajukan"), wa.newName, wa.newStatus)}
      {canRename && wa.name !== channel.name && <UseWaNameButton id={channel.id} name={wa.name} />}
    </div>
  );
}
