import { and, eq, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { ArrowLeft, Send, CheckCheck, XCircle, ShieldOff, Clock, MousePointerClick, Tag, Workflow, AlertTriangle } from "lucide-react";
import { db } from "@/lib/db";
import { broadcasts, channels, flows } from "@/lib/db/schema";
import { requirePageFeature } from "@/lib/entitlements";
import { requirePageAbility } from "@/lib/session";
import { cleanIDR, CHANNEL_META, type ChannelType } from "@/lib/format";
import { ActionLink } from "@/components/app/action-link";
import { StatusPill } from "@/components/app/status-pill";
import { SectionCard } from "@/components/app/section-card";
import { BroadcastRecipientsTable } from "@/components/app/broadcast-recipients-table";
import { CancelBroadcastButton } from "@/components/app/cancel-broadcast-button";
import { PostRefresher } from "@/components/app/posting/post-tools";
import { isSending, loadBroadcastRecipients } from "@/lib/automation-data";
import { broadcastBadge, broadcastText } from "@/lib/broadcast-flow";
import { BroadcastClicksTable } from "@/components/app/broadcast-clicks-table";
import { getLang } from "@/lib/i18n/server";
import { localeOf, makeT } from "@/lib/i18n/core";

function fmtDateTime(iso: string | null, locale = "id-ID") {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));
}

async function recipientCounts(tenantId: string, broadcastId: string) {
  try {
    const r = await db.execute(
      sql`select status, count(*)::int n from broadcast_recipients where tenant_id = ${tenantId} and broadcast_id = ${broadcastId} group by status`,
    );
    const rows = r as unknown as Array<{ status: string; n: number }>;
    const map: Record<string, number> = {};
    for (const row of rows) map[row.status] = Number(row.n);
    return map;
  } catch {
    return {};
  }
}

type ClickRow = { button: string; n: number };
type Clicker = { name: string | null; phone: string | null; button: string; at: string };

// Klik tombol per label + daftar pengklik terbaru (tenant-scoped).
async function buttonClicks(tenantId: string, broadcastId: string) {
  try {
    const [byButton, recent] = await Promise.all([
      db.execute(sql`
        select clicked_button as button, count(*)::int n
          from broadcast_recipients
         where tenant_id = ${tenantId} and broadcast_id = ${broadcastId} and clicked_button is not null
         group by clicked_button order by n desc`),
      db.execute(sql`
        select c.name, c.phone, r.clicked_button as button, r.clicked_at as at
          from broadcast_recipients r join contacts c on c.id = r.contact_id
         where r.tenant_id = ${tenantId} and r.broadcast_id = ${broadcastId} and r.clicked_button is not null
         order by r.clicked_at desc limit 50`),
    ]);
    return {
      byButton: (byButton as unknown as ClickRow[]).map((r) => ({ button: r.button, n: Number(r.n) })),
      recent: recent as unknown as Clicker[],
    };
  } catch {
    return { byButton: [] as ClickRow[], recent: [] as Clicker[] };
  }
}

export default async function BroadcastDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const session = await requirePageAbility("broadcast.manage");
  await requirePageFeature(session, "/broadcasts", "broadcast");
  const lang = await getLang();
  const t = makeT(lang);
  const loc = localeOf(lang);
  if (!session.tenantId) notFound();

  const b = await db.query.broadcasts.findFirst({
    where: and(eq(broadcasts.id, id), eq(broadcasts.tenantId, session.tenantId)),
  });
  if (!b) notFound();

  const [channel, counts, clicks, recipients, flow] = await Promise.all([
    db.query.channels.findFirst({
      where: and(eq(channels.id, b.channelId), eq(channels.tenantId, session.tenantId)),
    }),
    recipientCounts(session.tenantId, id),
    buttonClicks(session.tenantId, id),
    loadBroadcastRecipients(session.tenantId, id),
    b.flowId
      ? db.query.flows.findFirst({ where: and(eq(flows.id, b.flowId), eq(flows.tenantId, session.tenantId)), columns: { id: true, name: true } })
      : Promise.resolve(undefined),
  ]);
  const error = (b.stats as { error?: unknown } | null)?.error;
  // Tombol dari snapshot template, supaya tombol yang belum diklik tetap tampil (0).
  const snapButtons = ((b.templateParams as { buttons?: { text?: string }[] })?.buttons ?? [])
    .map((x) => x.text ?? "")
    .filter(Boolean);
  const clickMap = new Map(clicks.byButton.map((r) => [r.button, r.n]));
  const buttonRows = [...new Set([...snapButtons, ...clickMap.keys()])].map((label) => ({ label, n: clickMap.get(label) ?? 0 }));
  const totalClicks = buttonRows.reduce((a, r) => a + r.n, 0);

  const sent = (counts.sent ?? 0) + (counts.delivered ?? 0);
  const delivered = counts.delivered ?? 0;
  const failed = counts.failed ?? 0;
  const skipped = counts.skipped_optout ?? 0;
  const pending = counts.pending ?? 0;
  const total = sent + failed + skipped + pending;
  const badge = broadcastBadge(b.status, { sent, failed, skipped, pending });
  const chMeta = channel ? CHANNEL_META[channel.type as ChannelType] : null;

  const cards = [
    { label: t("Total Penerima"), value: total, icon: Send, tone: "#2547f9" },
    { label: t("Terkirim"), value: sent, icon: Send, tone: "#10b981" },
    { label: "Delivered", value: delivered, icon: CheckCheck, tone: "#0ea5e9" },
    { label: t("Gagal"), value: failed, icon: XCircle, tone: "#ef4444" },
    { label: t("Skip Opt-out"), value: skipped, icon: ShieldOff, tone: "#f59e0b" },
    { label: "Pending", value: pending, icon: Clock, tone: "#8b5cf6" },
  ];

  return (
    <div className="p-6">
      {isSending(b.status, b.scheduledAt) && <PostRefresher />}
      <ActionLink href="/broadcasts" variant="ghost" size="sm" className="mb-4 -ml-4 text-muted-foreground">
        <ArrowLeft className="size-4" /> {t("Kembali ke Riwayat Broadcast")}
      </ActionLink>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">{b.name}</h1>
            <StatusPill tone={badge.tone}>{t(badge.label)}</StatusPill>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {chMeta ? `${chMeta.label} · ` : ""}
            {b.scheduledAt ? `${b.status === "scheduled" ? t("Dijadwalkan") : t("Jadwal")} ${fmtDateTime(b.scheduledAt, loc)} WIB` : `${t("Dibuat")} ${fmtDateTime(b.createdAt, loc)}`}
          </p>
          {typeof error === "string" && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">
              <AlertTriangle className="size-3.5" /> {error}
            </p>
          )}
        </div>
        {b.status === "scheduled" && !b.flowId && <CancelBroadcastButton id={b.id} />}
        {flow && (
          <ActionLink href={`/flows/${flow.id}`} variant="outline">
            <Workflow className="size-4" /> {t("Buka flow")} {flow.name}
          </ActionLink>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="rounded-[16px] bg-card p-4">
              <span className="flex size-9 items-center justify-center rounded-lg" style={{ background: `${c.tone}1a`, color: c.tone }}>
                <Icon className="size-[18px]" />
              </span>
              <div className="mt-3 text-2xl font-bold tracking-tight">{cleanIDR(c.value)}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">{c.label}</div>
            </div>
          );
        })}
      </div>

      {/* Progress bar */}
      {total > 0 && (
        <SectionCard className="mt-6" title={t("Distribusi Pengiriman")}>
          <div className="flex h-3 overflow-hidden rounded-full bg-muted">
            {[
              { v: sent, c: "#10b981" },
              { v: failed, c: "#ef4444" },
              { v: skipped, c: "#f59e0b" },
              { v: pending, c: "#8b5cf6" },
            ].map((s, i) =>
              s.v > 0 ? <div key={i} style={{ width: `${(s.v / total) * 100}%`, background: s.c }} /> : null,
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
            <Legend c="#10b981" label={`${t("Terkirim")} ${cleanIDR(sent)}`} />
            <Legend c="#ef4444" label={`${t("Gagal")} ${cleanIDR(failed)}`} />
            <Legend c="#f59e0b" label={`${t("Skip opt-out")} ${cleanIDR(skipped)}`} />
            <Legend c="#8b5cf6" label={`Pending ${cleanIDR(pending)}`} />
          </div>
        </SectionCard>
      )}

      {buttonRows.length > 0 && (
        <SectionCard
          className="mt-6"
          title={t("Klik Tombol")}
          description={t("{n} penerima mengklik tombol", { n: cleanIDR(totalClicks) }) + (sent > 0 ? t(" · {p}% dari yang terkirim", { p: Math.round((totalClicks / sent) * 100) }) : "")}
        >
          <div className="space-y-3">
            {buttonRows.map((r) => {
              const pct = totalClicks > 0 ? (r.n / totalClicks) * 100 : 0;
              return (
                <div key={r.label}>
                  <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                    <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
                      <MousePointerClick className="size-3.5 shrink-0 text-indigo-500" />
                      <span className="truncate">{r.label}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      <b className="text-foreground">{cleanIDR(r.n)}</b> · {Math.round(pct)}%
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {clicks.recent.length > 0 && (
            <div className="mt-6">
              <BroadcastClicksTable rows={clicks.recent.map((c) => ({ ...c, at: String(c.at) }))} />
            </div>
          )}
          <p className="mt-3 flex items-start gap-1.5 text-xs text-muted-foreground">
            <Tag className="mt-0.5 size-3.5 shrink-0" />
            {t("Mau follow-up yang klik tombol tertentu? Tambahkan langkah Beri Tag di flow tombol itu, lalu broadcast ke tag tersebut.")}
          </p>
        </SectionCard>
      )}

      {total > 0 && (
        <SectionCard
          className="mt-6"
          title={t("Penerima")}
          description={total > recipients.length ? t("Menampilkan {n} dari {total} penerima, yang gagal lebih dulu.", { n: cleanIDR(recipients.length), total: cleanIDR(total) }) : undefined}
        >
          <BroadcastRecipientsTable rows={recipients} />
        </SectionCard>
      )}

      {/* Body snapshot */}
      <SectionCard className="mt-6" title={t("Isi Pesan")}>
        {b.bodySnapshot ? (
          <p className="whitespace-pre-wrap rounded-lg bg-muted/40 p-4 text-sm leading-relaxed text-foreground">{broadcastText(b.bodySnapshot, b.templateParams)}</p>
        ) : (
          <p className="text-sm text-muted-foreground">{b.templateId ? `${t("Template")}: ${b.templateId}` : t("Tidak ada isi pesan.")}</p>
        )}
      </SectionCard>
    </div>
  );
}

function Legend({ c, label }: { c: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-2.5 rounded-full" style={{ background: c }} /> {label}
    </span>
  );
}
