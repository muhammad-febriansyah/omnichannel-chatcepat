import { Check, X } from "lucide-react";
import { PALETTE_GROUPS } from "@/components/app/flow-builder/meta";
import type { TFn } from "@/lib/i18n/core";
import { CHANNEL_KINDS, PLAN_FEATURES, fmtLimit, fmtTokens, noSocial, nodeAllowed, openFeatures, openFlowNodes, whatsappOnly, type PlanEntitlements } from "@/lib/plan-config";
import { cn } from "@/lib/utils";

const ALL_NODES = PALETTE_GROUPS.flatMap((g) => g.kinds);
const TOTAL_NODES = ALL_NODES.length;

// What a plan includes, generated from its entitlements (not hand-written bullets).
export function EntitlementList({ e, t }: { e: PlanEntitlements; t: TFn }) {
  const perType = CHANNEL_KINDS.filter((c) => e.limits.channels[c.value]);
  const left = CHANNEL_KINDS.filter((c) => e.limits.channels[c.value] === 0);
  const features = openFeatures(e);
  // Comment steps have nothing to answer without Facebook or Instagram.
  const usable = (k: string) => !noSocial(e.limits) || (k !== "reply_comment" && k !== "private_reply");
  const nodes = ALL_NODES.filter((k) => usable(k) && (k === "broadcast_message" ? e.features.broadcast : nodeAllowed(openFlowNodes(e, ALL_NODES), k))).length;
  const rows: { ok: boolean; text: string }[] = [
    { ok: e.aiTokensMonthly > 0, text: e.aiTokensMonthly > 0 ? t("{n} token AI / bulan", { n: fmtTokens(e.aiTokensMonthly) }) : t("Tanpa token AI") },
    { ok: true, text: `${fmtLimit(e.limits.maxChannels)} channel${perType.length ? ` (${perType.map((c) => `${e.limits.channels[c.value]} ${c.label}`).join(", ")})` : ""}` },
    ...(whatsappOnly(e.limits) ? [{ ok: true, text: t("Khusus WhatsApp") }] : left.map((c) => ({ ok: false, text: c.label }))),
    { ok: true, text: t("{n} anggota tim", { n: fmtLimit(e.limits.maxAgents) }) },
    { ok: true, text: t("{n} dokumen pengetahuan", { n: fmtLimit(e.limits.maxKbDocs) }) },
    { ok: e.features.broadcast, text: e.features.broadcast ? t("Broadcast {n} penerima / bulan", { n: fmtLimit(e.limits.broadcastPerMonth) }) : "Broadcast" },
    { ok: e.features.automation, text: e.features.automation ? t("Automation · {a}/{b} langkah flow", { a: nodes, b: TOTAL_NODES }) : "Automation" },
    ...PLAN_FEATURES.filter((f) => !f.hidden && f.value !== "automation" && f.value !== "broadcast").map((f) => ({ ok: features[f.value], text: t(f.label) })),
  ];
  return (
    <ul className="space-y-2 text-sm">
      {rows.map((r) => (
        <li key={r.text} className={cn("flex items-start gap-2", !r.ok && "text-muted-foreground line-through decoration-muted-foreground/40")}>
          {r.ok ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" /> : <X className="mt-0.5 size-4 shrink-0 text-muted-foreground/60" />}
          <span>{r.text}</span>
        </li>
      ))}
    </ul>
  );
}
