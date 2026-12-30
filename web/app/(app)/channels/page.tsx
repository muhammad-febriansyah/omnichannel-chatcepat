import { desc, eq } from "drizzle-orm";
import { Lock, Plus, Plug, QrCode, RefreshCw } from "lucide-react";
import { db } from "@/lib/db";
import { channels } from "@/lib/db/schema";
import { channelUsage } from "@/lib/entitlements";
import { can } from "@/lib/rbac";
import { requirePageAbility } from "@/lib/session";
import { CHANNEL_META, ChannelType, statusLabel, timeAgo } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { ActionLink } from "@/components/app/action-link";
import { ChannelIcon } from "@/components/app/channel-icon";
import { WaDisplayName } from "@/components/app/wa-display-name";
import { StatusPill, type PillTone } from "@/components/app/status-pill";
import { Card, CardContent } from "@/components/ui/card";
import { DeleteButton } from "@/components/app/delete-button";
import { EditButton } from "@/components/app/action-button";
import { disconnectChannel } from "@/lib/actions";
import { Suspense } from "react";
import { ConnectToast } from "./connect-toast";
import { getLang } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n/core";

const STATUS_TONE: Record<string, PillTone> = {
  connected: "emerald",
  pending: "amber",
  disconnected: "red",
  banned: "red",
};

const DOT_CLS: Record<string, string> = {
  connected: "bg-emerald-500",
  pending: "bg-amber-500",
  disconnected: "bg-red-500",
  banned: "bg-red-500",
};

async function load(tenantId: string | null) {
  if (!tenantId) return [];
  try {
    return await db.query.channels.findMany({
      where: eq(channels.tenantId, tenantId),
      orderBy: [desc(channels.createdAt)],
    });
  } catch {
    return [];
  }
}

export default async function ChannelsPage() {
  const session = await requirePageAbility("channel.view");
  const [rows, usage] = await Promise.all([load(session.tenantId), channelUsage(session)]);
  const full = usage !== null && usage.max !== null && usage.used >= usage.max;
  const lang = await getLang();
  const t = makeT(lang);

  const connected = rows.filter((c) => c.status === "connected").length;

  return (
    <div className="p-6">
      <Suspense fallback={null}>
        <ConnectToast />
      </Suspense>
      <PageHeader
        icon={Plug}
        title={t("Channel")}
        description={
          rows.length
            ? usage && usage.max !== null
              ? t("{used} dari {max} channel terpakai · Paket {plan}", { used: usage.used, max: usage.max, plan: usage.planName })
              : t("{n} channel · {c} terhubung", { n: rows.length, c: connected })
            : t("WhatsApp, Telegram, Facebook, atau Instagram")
        }
        actions={
          full ? (
            <ActionLink href="/billing">
              <Lock className="size-4" /> {t("Upgrade untuk tambah channel")}
            </ActionLink>
          ) : (
            <ActionLink href="/channels/connect">
              <Plus className="size-4" /> {t("Hubungkan Channel")}
            </ActionLink>
          )
        }
      />

      {rows.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={Plug}
              title={t("Belum ada channel")}
              description={t("Hubungkan WhatsApp, Telegram, Facebook, atau Instagram untuk mulai menerima pesan.")}
              action={
                <ActionLink href="/channels/connect">
                  <Plus className="size-4" /> {t("Hubungkan channel pertama")}
                </ActionLink>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {rows.map((c) => {
            const meta = CHANNEL_META[c.type as ChannelType];
            const tone = STATUS_TONE[c.status] ?? "slate";
            const dot = DOT_CLS[c.status] ?? "bg-slate-400";
            const needsPairing =
              c.type === "wa_unofficial" && c.status !== "connected";
            const needsMetaLogin =
              (c.type === "facebook" || c.type === "instagram") &&
              c.status !== "connected";
            return (
              <div
                key={c.id}
                className="flex flex-col overflow-hidden rounded-[16px] border border-border bg-card shadow-sm transition-shadow hover:shadow-md"
              >
                {/* Identity */}
                <div className="flex items-start gap-3 p-4">
                  <div
                    className="grid size-11 shrink-0 place-items-center rounded-xl text-white shadow-sm"
                    style={{ background: meta?.color ?? "#94a3b8" }}
                  >
                    <ChannelIcon
                      type={c.type as ChannelType}
                      className="size-6 text-white"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold text-foreground">
                      {c.name}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">
                      {meta?.label} ·{" "}
                      {timeAgo(c.createdAt) === "baru saja"
                        ? t("ditambahkan baru saja")
                        : t("ditambahkan {ago} lalu", { ago: timeAgo(c.createdAt, lang) })}
                    </div>
                  </div>
                  <StatusPill tone={tone} className="shrink-0 gap-1.5">
                    <span className={`size-1.5 rounded-full ${dot}`} />
                    {t(statusLabel(c.status))}
                  </StatusPill>
                </div>
                {c.type === "wa_official" && c.status === "connected" && (
                  <div className="px-4 pb-4">
                    <Suspense fallback={<div className="h-5 w-48 animate-pulse rounded bg-muted" />}>
                      <WaDisplayName channel={c} canRename={can(session, "channel.connect")} />
                    </Suspense>
                  </div>
                )}

                {/* Actions. Auto-reply & flows are set in Automation, not per card. */}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/40 px-4 py-2.5">
                  <span className="text-[11.5px] text-muted-foreground">
                    {c.status === "connected"
                      ? t("Siap menerima & mengirim pesan")
                      : c.status === "pending"
                        ? t("Menunggu dihubungkan")
                        : t("Terputus — hubungkan ulang")}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {needsPairing && (
                      <ActionLink
                        href={`/channels/${c.id}/pair`}
                        variant="outline"
                        size="sm"
                      >
                        {c.status === "pending" ? (
                          <QrCode className="size-4" />
                        ) : (
                          <RefreshCw className="size-4" />
                        )}
                        {c.status === "pending" ? t("Scan QR") : t("Hubungkan ulang")}
                      </ActionLink>
                    )}
                    {needsMetaLogin && (
                      // Plain <a>: an API route that redirects to Facebook must not be prefetched.
                      <a
                        href={`/api/channels/facebook/oauth/start?platform=${c.type}`}
                        className="inline-flex h-7 items-center gap-1 rounded-[min(var(--radius-md),12px)] border border-border bg-background px-2.5 text-[0.8rem] font-medium hover:bg-muted"
                      >
                        <RefreshCw className="size-3.5" /> {t("Hubungkan ulang")}
                      </a>
                    )}
                    <EditButton
                      href={`/channels/${c.id}/edit`}
                      label={t("Ubah nama")}
                    />
                    <DeleteButton
                      onConfirm={async () => {
                        "use server";
                        await disconnectChannel(c.id);
                      }}
                      title={t("Putuskan channel?")}
                      description={
                        <>
                          {t("Channel")}{" "}
                          <span className="font-semibold">{c.name}</span>{" "}
                          {t("akan diputus. Pesan masuk berhenti dan kredensial dihapus. Hubungkan ulang untuk mengaktifkan lagi.")}
                          <span className="mt-2 block font-semibold text-danger">
                            {t("Semua riwayat chat, broadcast, dan postingan channel ini di dashboard ikut terhapus permanen dan tidak kembali walau dihubungkan ulang.")}
                          </span>
                        </>
                      }
                      successMessage={t("Channel diputus")}
                      triggerLabel={t("Putuskan")}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
