import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { AlertTriangle, Plus, Workflow, Zap, ArrowRight, ListChecks, Clock, LayoutTemplate, ChevronLeft, ChevronRight, GraduationCap, Megaphone, ShieldCheck, Settings2, BookOpen } from "lucide-react";
import { loadBroadcastHistory, loadKnowledgeOverview } from "@/lib/automation-data";
import { KnowledgeTab } from "@/components/app/knowledge/knowledge-tab";
import { ReplySettings } from "@/components/app/reply-settings";
import type { FallbackAction } from "@/lib/actions";
import { BroadcastsTable } from "@/components/app/broadcasts-table";
import { can } from "@/lib/rbac";
import { FlowTemplatesGallery } from "@/components/app/flow-templates-gallery";
import { FlowGuide } from "@/components/app/flow-guide";
import { TEMPLATE_CATEGORIES, type TemplateCategory } from "@/lib/flow-templates";
import { cn } from "@/lib/utils";
import { ActionLink } from "@/components/app/action-link";
import { ChannelBadge } from "@/components/app/channel-icon";
import { takenAccounts, triggerInfo } from "@/lib/flow-conflicts";
import { LinkAccountStrip } from "@/components/app/link-account-dialog";
import { statusLabel, timeAgo, type ChannelType } from "@/lib/format";
import { db } from "@/lib/db";
import { channels, flows } from "@/lib/db/schema";
import { requirePageAbility } from "@/lib/session";
import { allowedFlowNodes, hasFeature } from "@/lib/entitlements";
import { createFlow, deleteFlow } from "@/lib/actions";
import { DeleteButton } from "@/components/app/delete-button";
import { UrlSearch } from "@/components/app/url-search";
import { FlowActiveToggle } from "@/components/app/flow-active-toggle";
import { PlanLock } from "@/components/app/plan-lock";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { StatusPill } from "@/components/app/status-pill";
import { Card, CardContent } from "@/components/ui/card";
import { getLang } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n/core";

const PAGE_SIZE = 9;

async function load(tenantId: string | null) {
  if (!tenantId) return [];
  try {
    return await db.query.flows.findMany({
      where: eq(flows.tenantId, tenantId),
      // Not by updatedAt: switching a flow on or off would move its card to another page.
      orderBy: [desc(flows.createdAt), desc(flows.id)],
    });
  } catch {
    return [];
  }
}

// Automation → Pengaturan Balasan: per-account auto-reply + what happens when no flow matches.
async function replySettings(tenantId: string) {
  const accounts = await db.query.channels.findMany({
    where: eq(channels.tenantId, tenantId),
    orderBy: [desc(channels.createdAt)],
    columns: { id: true, name: true, type: true, status: true, autoReplyEnabled: true, fallbackAction: true, fallbackMessage: true },
  });
  const first = accounts[0];
  return (
    <ReplySettings
      accounts={accounts.map((c) => ({ id: c.id, name: c.name, type: c.type, status: c.status, autoReply: c.autoReplyEnabled }))}
      fallbackAction={(first?.fallbackAction ?? "message") as FallbackAction}
      fallbackMessage={first?.fallbackMessage ?? ""}
    />
  );
}

function PageLink({ page, q, disabled, label, children }: { page: number; q: string; disabled: boolean; label: string; children: React.ReactNode }) {
  const cls = buttonVariants({ variant: "outline", size: "icon-sm" });
  if (disabled) return <span aria-hidden className={cn(cls, "opacity-50")}>{children}</span>;
  return (
    <Link href={`/flows?${new URLSearchParams({ ...(q && { q }), ...(page > 1 && { hal: String(page) }) })}`} aria-label={label} className={cls}>
      {children}
    </Link>
  );
}

type Tab = "flow" | "broadcast" | "template" | "pengetahuan" | "pengaturan" | "panduan";

const TABS: { value: Tab; label: string; icon: React.ElementType }[] = [
  { value: "flow", label: "Flow", icon: Workflow },
  { value: "broadcast", label: "Riwayat Broadcast", icon: Megaphone },
  { value: "template", label: "Template", icon: LayoutTemplate },
  { value: "pengetahuan", label: "Pengetahuan", icon: BookOpen },
  { value: "pengaturan", label: "Pengaturan Balasan", icon: Settings2 },
  { value: "panduan", label: "Panduan", icon: GraduationCap },
];

export default async function FlowsPage({ searchParams }: { searchParams: Promise<{ tab?: string; kat?: string; hal?: string; q?: string | string[] }> }) {
  const session = await requirePageAbility("flow.manage");
  const { tab: rawTab, kat, hal, q: rawQ } = await searchParams;
  const q = (Array.isArray(rawQ) ? rawQ[0] : (rawQ ?? "")).trim();
  const lang = await getLang();
  const t = makeT(lang);
  const canBroadcast = can(session, "broadcast.manage");
  const tabs = TABS.filter((x) => x.value !== "broadcast" || canBroadcast);
  const tab: Tab = tabs.some((x) => x.value === rawTab) ? (rawTab as Tab) : "flow";
  const category = TEMPLATE_CATEGORIES.find((c) => c.value === kat)?.value as TemplateCategory | undefined;
  if (!(await hasFeature(session, "automation")) && !(await hasFeature(session, "broadcast"))) {
    return (
      <PlanLock
        title={t("Otomasi")}
        feature={t("Otomasi (Flow Builder)")}
        needs={["automation", "broadcast"]}
        description={t("Bangun chatbot alur otomatis untuk membalas pelanggan.")}
      />
    );
  }
  const [rows, accounts, history] = await Promise.all([
    load(session.tenantId),
    tab === "flow" && session.tenantId
      ? db.query.channels.findMany({
          where: eq(channels.tenantId, session.tenantId),
          columns: { id: true, name: true, type: true, status: true },
        })
      : Promise.resolve([]),
    tab === "broadcast" && session.tenantId ? loadBroadcastHistory(session.tenantId).catch(() => []) : Promise.resolve([]),
  ]);

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const activeInfos = rows.filter((f) => f.status === "active").map(triggerInfo);
  const active = activeInfos.length;
  const needle = q.toLowerCase();
  const found = needle
    ? rows.filter((f) => {
        const def = f.definition as { nodes?: { type?: string; trigger?: { match?: string[] } }[] };
        const keywords = def?.nodes?.find((n) => n?.type === "trigger")?.trigger?.match ?? [];
        const names = triggerInfo(f).channels.map((id) => accountById.get(id)?.name ?? "");
        return [f.name, ...keywords, ...names].some((x) => x.toLowerCase().includes(needle));
      })
    : rows;
  const pageCount = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const page = Math.min(pageCount, Math.max(1, Math.floor(Number(hal)) || 1));
  const from = (page - 1) * PAGE_SIZE;
  const pageRows = found.slice(from, from + PAGE_SIZE);

  return (
    <div className="p-6">
      <PageHeader
        title="Automation"
        description={
          rows.length
            ? t("{n} flow · {a} aktif — pemicu, pesan, menu, dan AI Agent dalam satu kanvas", { n: rows.length, a: active })
            : t("Bangun alur balas otomatis: pemicu → pesan → menu → AI Agent (pengetahuan & promo diatur di node AI)")
        }
        actions={
          tab === "broadcast" ? (
            <ActionLink href="/flows?tab=template&kat=broadcast">
              <Megaphone className="size-4" /> {t("Broadcast Baru")}
            </ActionLink>
          ) : tab === "flow" ? (
            <div className="flex flex-wrap gap-2">
              <ActionLink href="/flows?tab=template" variant="outline">
                <LayoutTemplate className="size-4" /> {t("Dari Template")}
              </ActionLink>
              <form action={createFlow}>
                <Button type="submit" size="lg">
                  <Plus className="size-4" /> {t("Flow Baru")}
                </Button>
              </form>
            </div>
          ) : null
        }
        tabs={
          <div className="inline-flex flex-wrap gap-1 rounded-[16px] border border-border bg-card p-1 shadow-sm">
            {tabs.map((x) => {
              const Icon = x.icon;
              const isActive = x.value === tab;
              return (
                <Link
                  key={x.value}
                  href={x.value === "flow" ? "/flows" : `/flows?tab=${x.value}`}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
                    isActive ? "bg-brand-blue text-white shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icon className="size-4" /> {t(x.label)}
                </Link>
              );
            })}
          </div>
        }
      />

      {tab === "template" && <FlowTemplatesGallery key={category ?? "all"} category={category} allowedNodes={await allowedFlowNodes(session)} />}
      {tab === "panduan" && <FlowGuide />}
      {tab === "pengaturan" && session.tenantId && (await replySettings(session.tenantId))}
      {tab === "pengetahuan" && session.tenantId && <KnowledgeTab {...await loadKnowledgeOverview(session.tenantId)} catalog={await hasFeature(session, "catalog")} />}
      {tab === "broadcast" && (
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
          <Card>
            <CardContent className="pt-6">
              <BroadcastsTable rows={history} />
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "flow" && (
      <Card>
        <CardContent className="pt-6">
          {rows.length === 0 ? (
            <EmptyState
              icon={Workflow}
              title={t("Belum ada flow")}
              description={t("Buat alur balas otomatis: pemicu (keyword, pesan masuk) → aksi. Hemat waktu tim CS.")}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <ActionLink href="/flows?tab=template" variant="outline">
                    <LayoutTemplate className="size-4" /> {t("Pilih template")}
                  </ActionLink>
                  <form action={createFlow}>
                    <Button type="submit" size="lg">
                      <Plus className="size-4" /> {t("Flow kosong")}
                    </Button>
                  </form>
                </div>
              }
            />
          ) : (
            <>
            <UrlSearch q={q} path="/flows" placeholder={t("Cari nama flow, keyword, atau akun…")} label={t("Cari flow")} className="mb-4" />
            {found.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">{t("Tidak ada hasil untuk “{q}”.", { q })}</p>}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {pageRows.map((f) => {
                const isActive = f.status === "active";
                const def = f.definition as {
                  nodes?: { type?: string; trigger?: { match?: string[] } }[];
                  ui?: { nodes?: { type?: string }[] };
                };
                // Canvas nodes = what the user built; runtime nodes include menu internals.
                const stepCount = (def?.ui?.nodes ?? def?.nodes ?? []).filter((n) => n?.type !== "trigger").length;
                const keywords = def?.nodes?.find((n) => n?.type === "trigger")?.trigger?.match ?? [];
                const triggerLabel = t(
                  f.trigger === "welcome"
                    ? "Awal percakapan"
                    : f.trigger === "fallback"
                      ? "Cadangan"
                      : f.trigger === "button"
                        ? "Klik tombol"
                        : f.trigger === "comment"
                          ? "Komentar FB/IG"
                          : f.trigger === "broadcast"
                            ? "Broadcast terjadwal"
                            : "Keyword");
                const info = triggerInfo(f);
                // A deleted account is no longer in the map, so its flow shows as unlinked.
                const linked = info.channels.flatMap((id) => accountById.get(id) ?? []);
                // Flows activated before the one-account rule answer every account.
                const everyAccount = isActive && info.kind !== "broadcast" && info.channels.length === 0;
                return (
                  <div
                    key={f.id}
                    className="group relative flex flex-col gap-3 rounded-[16px] border border-border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-blue/40 hover:shadow-md"
                  >
                    <Link href={`/flows/${f.id}${linked.length || everyAccount ? "" : "?pemicu=1"}`} className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-brand-blue dark:bg-blue-500/10">
                        <Workflow className="size-5" />
                      </div>
                      <StatusPill tone={isActive ? "emerald" : "slate"} className="gap-1.5">
                        <span className={`size-1.5 rounded-full ${isActive ? "bg-emerald-500" : "bg-slate-400"}`} />
                        {isActive ? t("Aktif") : t("Nonaktif")}
                      </StatusPill>
                    </div>
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{f.name}</div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-md bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          <Zap className="size-3 text-amber-500" /> {triggerLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          <ListChecks className="size-3 text-brand-blue" /> {t("{n} langkah", { n: stepCount })}
                        </span>
                      </div>
                      {(f.trigger === "keyword" || f.trigger === "button" || f.trigger === "comment") && keywords.length > 0 && (
                        <p className="mt-2 truncate text-xs text-muted-foreground">
                          {t(f.trigger === "button" ? "Tombol" : f.trigger === "comment" ? "Kata kunci" : "Keyword")}: {keywords.slice(0, 4).join(", ")}
                          {keywords.length > 4 ? ` +${keywords.length - 4}` : ""}
                        </p>
                      )}
                    </div>
                    </Link>
                    {linked.length > 0 ? (
                      <div className="mt-auto flex items-center gap-2 rounded-xl bg-muted/50 px-3 py-2 text-xs">
                        <ChannelBadge type={linked[0].type as ChannelType} size="md" />
                        <span className="min-w-0 flex-1 truncate font-medium">{linked.map((a) => a.name).join(", ")}</span>
                        {linked.length === 1 && linked[0].status !== "connected" && (
                          <StatusPill tone="amber">{t(statusLabel(linked[0].status))}</StatusPill>
                        )}
                      </div>
                    ) : everyAccount ? (
                      <div className="mt-auto rounded-xl bg-muted/50 px-3 py-2 text-xs font-medium">{t("Semua akun")}</div>
                    ) : isActive && info.kind === "broadcast" ? (
                      // Saving a live broadcast reschedules it, so its account is picked in the editor.
                      <Link href={`/flows/${f.id}?pemicu=1`} className="mt-auto rounded-xl border border-dashed border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
                        {t("Belum ada akun tertaut")}
                      </Link>
                    ) : (
                      <LinkAccountStrip flowId={f.id} flowName={f.name} kind={info.kind} accounts={accounts} taken={takenAccounts(activeInfos.filter((o) => o.id !== f.id))} />
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <Clock className="size-3" />{" "}
                        {timeAgo(f.updatedAt) === "baru saja" ? t("Diperbarui baru saja") : t("Diperbarui {ago} lalu", { ago: timeAgo(f.updatedAt, lang) })}
                      </span>
                      <span className="flex items-center gap-1.5">
                        {/* Broadcasts are scheduled from the editor; here they can only be stopped. */}
                        {(f.trigger !== "broadcast" || isActive) && <FlowActiveToggle id={f.id} name={f.name} active={isActive} />}
                        <DeleteButton
                          onConfirm={deleteFlow.bind(null, f.id)}
                          title={t("Hapus flow?")}
                          description={
                            <>
                              Flow <span className="font-semibold text-foreground">{f.name}</span>{" "}
                              {t("dihapus permanen dan berhenti membalas pesan.")}
                              {f.trigger === "broadcast" ? ` ${t("Broadcast yang belum terkirim ikut dibatalkan.")}` : ""}
                            </>
                          }
                          successMessage={t("Flow dihapus")}
                        />
                        <Link href={`/flows/${f.id}`} className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-brand-blue">
                          {t("Buka editor")} <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
                        </Link>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            {pageCount > 1 && (
              <nav aria-label={t("Halaman flow")} className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                <span>
                  {t("Menampilkan")} <b className="font-semibold text-foreground">{from + 1}–{from + pageRows.length}</b> {t("dari")} {found.length}
                </span>
                <div className="flex items-center gap-2">
                  <PageLink q={q} page={page - 1} disabled={page === 1} label={t("Halaman sebelumnya")}>
                    <ChevronLeft className="size-4" />
                  </PageLink>
                  <span className="tabular-nums">{t("Halaman {a} dari {b}", { a: page, b: pageCount })}</span>
                  <PageLink q={q} page={page + 1} disabled={page === pageCount} label={t("Halaman berikutnya")}>
                    <ChevronRight className="size-4" />
                  </PageLink>
                </div>
              </nav>
            )}
            </>
          )}
        </CardContent>
      </Card>
      )}
    </div>
  );
}
