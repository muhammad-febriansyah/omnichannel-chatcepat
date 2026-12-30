import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { AlertTriangle, ArrowRight, Megaphone, ShieldCheck } from "lucide-react";
import { ActionLink } from "@/components/app/action-link";
import { BroadcastsTable } from "@/components/app/broadcasts-table";
import { PageHeader } from "@/components/app/page-header";
import { PlanLock } from "@/components/app/plan-lock";
import { Card, CardContent } from "@/components/ui/card";
import { loadBroadcastHistory } from "@/lib/automation-data";
import { db } from "@/lib/db";
import { flows } from "@/lib/db/schema";
import { hasFeature } from "@/lib/entitlements";
import { timeAgo } from "@/lib/format";
import { getLang } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n/core";
import { requirePageAbility } from "@/lib/session";

// A broadcast is a flow with the "Broadcast terjadwal" trigger; it is edited on the flow canvas.
async function loadDrafts(tenantId: string) {
  return db.query.flows.findMany({
    where: and(eq(flows.tenantId, tenantId), eq(flows.trigger, "broadcast"), eq(flows.status, "draft")),
    columns: { id: true, name: true, updatedAt: true },
    orderBy: [desc(flows.updatedAt)],
    limit: 50,
  });
}

export default async function BroadcastsPage() {
  const session = await requirePageAbility("broadcast.manage");
  const lang = await getLang();
  const t = makeT(lang);
  const description = t("Kirim pesan massal WhatsApp ke kontak yang sudah opt-in.");
  if (!(await hasFeature(session, "broadcast"))) {
    return <PlanLock title="Broadcast" feature="Broadcast" needs={["broadcast"]} description={description} />;
  }
  const [history, allDrafts] = session.tenantId
    ? await Promise.all([loadBroadcastHistory(session.tenantId).catch(() => []), loadDrafts(session.tenantId).catch(() => [])])
    : [[], []];
  // One flow sends once: a sent one switched back to draft has nothing left to send.
  const sent = new Set(history.filter((b) => b.status === "done" || b.status === "running").map((b) => b.flowId));
  const drafts = allDrafts.filter((f) => !sent.has(f.id));

  return (
    <div className="p-6">
      <PageHeader
        title="Broadcast"
        description={description}
        actions={
          <ActionLink href="/broadcasts/new">
            <Megaphone className="size-4" /> {t("Broadcast Baru")}
          </ActionLink>
        }
      />
      <div className="space-y-4">
        <div role="note" className="flex items-start gap-3 rounded-[16px] border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>{t("Kirim broadcast lewat WhatsApp Business API (akun WA Official) supaya nomor Anda tidak diblokir Meta. Nomor yang dihubungkan lewat QR berisiko diblokir.")}</p>
        </div>
        <div className="flex items-start gap-3 rounded-[16px] bg-card p-4 text-sm">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
            <ShieldCheck className="size-[18px]" />
          </span>
          <p className="text-muted-foreground">
            {t("Broadcast dibuat sebagai flow dengan pemicu Broadcast terjadwal: pilih akun WhatsApp, penerima, dan jadwal, lalu atur langkah saat kontak membalas atau klik tombol. Hanya kontak opt-in yang dikirimi.")}
          </p>
        </div>
        {drafts.length > 0 && (
          <Card>
            <CardContent className="pt-6">
              <h2 className="mb-2 text-sm font-semibold">{t("Draf belum dikirim")}</h2>
              <ul className="divide-y divide-border text-sm">
                {drafts.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{f.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {timeAgo(f.updatedAt) === "baru saja" ? t("Diperbarui baru saja") : t("Diperbarui {ago} lalu", { ago: timeAgo(f.updatedAt, lang) })}
                      </p>
                    </div>
                    <Link href={`/flows/${f.id}`} className="inline-flex shrink-0 items-center gap-1 font-medium text-brand-blue">
                      {t("Buka editor")} <ArrowRight className="size-3.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardContent className="pt-6">
            <h2 className="mb-4 text-sm font-semibold">{t("Riwayat Broadcast")}</h2>
            <BroadcastsTable rows={history} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
