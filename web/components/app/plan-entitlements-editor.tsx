"use client";

import { BarChart3, Check, ImagePlus, Infinity as InfinityIcon, Lock, Megaphone, MessageCircle, Package, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NODE_META, PALETTE_GROUPS } from "@/components/app/flow-builder/meta";
import { navFor } from "@/lib/nav";
import { CHANNEL_KINDS, PLAN_FEATURES, fmtTokens, noSocial, openFeatures, whatsappOnly, type PlanEntitlements, type PlanFeature, type PlanLimitsConfig } from "@/lib/plan-config";
import { cn } from "@/lib/utils";

// One click: only WhatsApp accounts, or every type again. Limits already typed stay.
const onlyWhatsApp = (c: PlanLimitsConfig["channels"]) => ({
  wa_official: c.wa_official || null,
  wa_unofficial: c.wa_unofficial || null,
  instagram: 0,
  facebook: 0,
  telegram: 0,
});
const everyChannel = (c: PlanLimitsConfig["channels"]) =>
  Object.fromEntries(CHANNEL_KINDS.map((k) => [k.value, c[k.value] || null])) as PlanLimitsConfig["channels"];

const ALL_NODES: string[] = PALETTE_GROUPS.flatMap((g) => g.kinds);

const FEATURE_ICON: Partial<Record<PlanFeature, React.ElementType>> = {
  automation: Workflow,
  broadcast: Megaphone,
  catalog: Package,
  reports: BarChart3,
  comments: MessageCircle,
  posts: ImagePlus,
};

type Props = { value: PlanEntitlements; onChange: (v: PlanEntitlements) => void };

// Number field where empty = unlimited (shown as ∞).
function LimitInput({ id, label, value, onChange }: { id: string; label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          inputMode="numeric"
          value={value === null ? "" : value.toLocaleString("id-ID")}
          onChange={(e) => {
            const d = e.target.value.replace(/\D/g, "");
            onChange(d === "" ? null : Number(d));
          }}
          placeholder="Tanpa batas"
          className="h-11 pr-9 tabular-nums"
        />
        {value === null && <InfinityIcon className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />}
      </div>
    </div>
  );
}

export function PlanSection({ title, hint, action, children }: { title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border-t border-border pt-6 first:border-t-0 first:pt-0">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{title}</h3>
          {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Wizard step "Batas": AI tokens, channels, team, knowledge, broadcast. Empty number = unlimited. */
export function PlanLimitsFields({ value: v, onChange }: Props) {
  const setLimit = (patch: Partial<PlanEntitlements["limits"]>) => onChange({ ...v, limits: { ...v.limits, ...patch } });
  const wa = whatsappOnly(v.limits);
  return (
    <div className="space-y-6">
      <PlanSection
        title="Channel"
        hint="Jumlah akun yang bisa dihubungkan. Kosong = tanpa batas, 0 = tidak termasuk paket."
        action={
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant={wa ? "default" : "outline"} aria-pressed={wa} onClick={() => setLimit({ channels: onlyWhatsApp(v.limits.channels) })}>
              WhatsApp saja
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setLimit({ channels: everyChannel(v.limits.channels) })}>
              Semua jenis channel
            </Button>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <LimitInput id="maxChannels" label="Total semua channel" value={v.limits.maxChannels} onChange={(x) => setLimit({ maxChannels: x })} />
          {CHANNEL_KINDS.map((c) => (
            <LimitInput
              key={c.value}
              id={`ch-${c.value}`}
              label={c.label}
              value={v.limits.channels[c.value]}
              onChange={(x) => setLimit({ channels: { ...v.limits.channels, [c.value]: x } })}
            />
          ))}
        </div>
      </PlanSection>

      <PlanSection title="Token AI" hint="Kuota per bulan, reset tiap awal bulan WIB. Tenant bisa menambah lewat paket top-up.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="aiTokens">Token AI / bulan</Label>
            <Input
              id="aiTokens"
              placeholder="1.000.000"
              inputMode="numeric"
              value={v.aiTokensMonthly.toLocaleString("id-ID")}
              onChange={(e) => onChange({ ...v, aiTokensMonthly: Number(e.target.value.replace(/\D/g, "") || 0) })}
              className="h-11 tabular-nums"
            />
            <p className="text-xs text-muted-foreground">≈ {fmtTokens(v.aiTokensMonthly)} token · 0 = AI tidak termasuk paket</p>
          </div>
        </div>
      </PlanSection>

      <PlanSection title="Tim, pengetahuan, dan broadcast">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <LimitInput id="maxAgents" label="Anggota tim" value={v.limits.maxAgents} onChange={(x) => setLimit({ maxAgents: x })} />
          <LimitInput id="maxKbDocs" label="Dokumen pengetahuan AI" value={v.limits.maxKbDocs} onChange={(x) => setLimit({ maxKbDocs: x })} />
          <LimitInput id="broadcast" label="Penerima broadcast / bulan" value={v.limits.broadcastPerMonth} onChange={(x) => setLimit({ broadcastPerMonth: x })} />
        </div>
      </PlanSection>
    </div>
  );
}

/** Wizard step "Menu & fitur": what the client sees, with their sidebar next to it, and the flow steps. */
export function PlanMenusFields({ value: v, onChange }: Props) {
  const open = openFeatures(v);
  const sections = navFor({ role: "client", features: open, impersonating: false });
  const flows = open.automation || open.broadcast;

  // Steps that follow a feature or channel, whatever is chosen here.
  const closedBy = (k: string): string | null =>
    k === "send_catalog" && !v.features.catalog
      ? "Butuh fitur Katalog Produk"
      : k === "broadcast_message" && !v.features.broadcast
        ? "Butuh fitur Broadcast"
        : (k === "reply_comment" || k === "private_reply") && noSocial(v.limits)
          ? "Butuh channel Facebook atau Instagram"
          : null;
  const nodes = v.flowNodes ?? ALL_NODES;
  const isOn = (k: string) => !closedBy(k) && (k === "broadcast_message" || nodes.includes(k));
  const onCount = ALL_NODES.filter(isOn).length;
  const toggleNode = (k: string) => {
    const next = nodes.includes(k) ? nodes.filter((x) => x !== k) : [...nodes, k];
    onChange({ ...v, flowNodes: ALL_NODES.every((n) => next.includes(n)) ? null : next });
  };

  return (
    <div className="space-y-6">
      <PlanSection title="Menu yang didapat" hint="Menu yang dimatikan hilang dari sidebar klien, dan halamannya ikut terkunci.">
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
          <ul className="divide-y divide-border overflow-hidden rounded-[16px] border border-border">
            {PLAN_FEATURES.filter((f) => !f.hidden).map((f) => {
              const closed = (f.value === "comments" || f.value === "posts") && noSocial(v.limits);
              const on = v.features[f.value] && !closed;
              const Icon = FEATURE_ICON[f.value] ?? Package;
              return (
                <li key={f.value}>
                  <label className={cn("flex items-center gap-3 px-4 py-3", closed ? "cursor-not-allowed" : "cursor-pointer hover:bg-muted/40")}>
                    <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", on ? "bg-blue-50 text-brand-blue dark:bg-blue-500/10" : "bg-muted text-muted-foreground")}>
                      <Icon className="size-4.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-sm font-medium", !on && "text-muted-foreground")}>{f.label}</span>
                      <span className="block text-xs text-muted-foreground">{closed ? "Butuh channel Facebook atau Instagram di paket ini" : f.desc}</span>
                    </span>
                    <Switch checked={on} disabled={closed} onCheckedChange={(x) => onChange({ ...v, features: { ...v.features, [f.value]: x } })} />
                  </label>
                </li>
              );
            })}
          </ul>
          <aside aria-label="Sidebar klien" className="rounded-[16px] bg-muted/50 p-4">
            <p className="text-xs font-semibold">Sidebar klien</p>
            <p className="mb-3 text-[11px] text-muted-foreground">Persis yang dilihat klien paket ini.</p>
            <div className="space-y-3">
              {sections.map((s) => (
                <div key={s.id}>
                  <p className="mb-1 text-[11px] text-muted-foreground">{s.title}</p>
                  <ul className="space-y-1">
                    {s.items.map((it) => (
                      <li key={it.href} className="flex items-center gap-2 text-xs font-medium">
                        <it.icon className="size-3.5 shrink-0 text-muted-foreground" /> {it.label}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {flows && !open.automation && <p className="mt-3 border-t border-border pt-3 text-[11px] text-muted-foreground">Automation tetap tampil karena broadcast dibuat di sana.</p>}
          </aside>
        </div>
      </PlanSection>

      <PlanSection
        title="Langkah flow"
        hint={flows ? "Langkah yang dimatikan tampil terkunci di editor Automation." : undefined}
        action={
          flows && (
            <div className="flex items-center gap-2">
              <span className="text-xs tabular-nums text-muted-foreground">
                {onCount} dari {ALL_NODES.length} aktif
              </span>
              <Button type="button" size="sm" variant="outline" onClick={() => onChange({ ...v, flowNodes: null })}>
                Pilih semua
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => onChange({ ...v, flowNodes: [] })}>
                Kosongkan
              </Button>
            </div>
          )
        }
      >
        {!flows ? (
          <p className="rounded-[16px] bg-muted/50 px-4 py-3 text-sm text-muted-foreground">Nyalakan Automation atau Broadcast dulu untuk memilih langkah flow.</p>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-[16px] border border-border">
            {PALETTE_GROUPS.map((g) => (
              <div key={g.group} role="group" aria-label={g.group} className="grid gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[190px_minmax(0,1fr)] sm:items-center">
                <div>
                  <p className="text-sm font-medium">{g.group}</p>
                  <p className="text-xs text-muted-foreground">{g.hint}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {g.kinds.map((k) => {
                    const { icon: Icon, label } = NODE_META[k];
                    const on = isOn(k);
                    const closed = closedBy(k);
                    const fixed = !!closed || k === "broadcast_message"; // follows the Broadcast switch
                    return (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={on}
                        disabled={fixed}
                        onClick={() => toggleNode(k)}
                        className={cn(
                          "inline-flex min-h-9 items-center gap-2 rounded-full border px-3 py-1.5 text-left text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                          on ? "border-brand-blue/40 bg-blue-50 font-medium text-brand-blue dark:bg-blue-500/10 dark:text-blue-300" : "border-border text-muted-foreground",
                          !fixed && "hover:border-brand-blue",
                          closed && "border-dashed",
                        )}
                      >
                        <Icon className="size-4 shrink-0" />
                        <span>
                          {label}
                          {closed && <span className="block text-[11px]">{closed}</span>}
                        </span>
                        {on ? <Check className="size-3.5 shrink-0" /> : <Lock className="size-3.5 shrink-0 opacity-60" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </PlanSection>
    </div>
  );
}
