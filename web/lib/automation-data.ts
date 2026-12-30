import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "./db";
import { aiAgentKnowledge, aiAgents, aiUnanswered, broadcastRecipients, broadcasts, contacts, knowledgeDocuments, knowledgeFaqs, products, promos } from "./db/schema";
import type { RecipientRow } from "@/components/app/broadcast-recipients-table";
import type { BroadcastRow } from "@/components/app/broadcasts-table";
import { hasUnfillableVars, type BroadcastTemplates } from "./broadcast-flow";
import { listWaTemplates } from "./wa-templates";
import {
  businessFromEngine,
  normalizeAiConfig,
  type AgentInput,
  type PromoItem,
  type PromoState,
} from "./ai-agent-options";

export type AgentSummary = {
  id: string;
  name: string;
  role: string;
  tone: string;
  assistantName: string;
  businessName: string;
  isDefault: boolean;
  isActive: boolean;
  updatedAt: string;
};

// Menu Asisten AI list + pickers (Pengaturan Balasan, flow AI node).
export async function loadAgents(tenantId: string): Promise<AgentSummary[]> {
  const rows = await db.query.aiAgents.findMany({
    where: eq(aiAgents.tenantId, tenantId),
    orderBy: [desc(aiAgents.isDefault), aiAgents.createdAt],
    columns: { id: true, name: true, role: true, tone: true, businessInfo: true, isDefault: true, isActive: true, updatedAt: true },
  });
  return rows.map((a) => {
    const info = businessFromEngine(a.businessInfo);
    return {
      id: a.id,
      name: a.name,
      role: a.role,
      tone: a.tone,
      assistantName: info.assistantName,
      businessName: info.businessName,
      isDefault: a.isDefault,
      isActive: a.isActive,
      updatedAt: a.updatedAt,
    };
  });
}

// One assistant as editor values (null = not this tenant's).
export async function loadAgent(tenantId: string, id: string): Promise<(AgentInput & { id: string; isDefault: boolean }) | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const a = await db.query.aiAgents.findFirst({ where: and(eq(aiAgents.id, id), eq(aiAgents.tenantId, tenantId)) });
  if (!a) return null;
  const docs = await db
    .select({ id: aiAgentKnowledge.documentId })
    .from(aiAgentKnowledge)
    .where(and(eq(aiAgentKnowledge.tenantId, tenantId), eq(aiAgentKnowledge.agentId, a.id)));
  const config = normalizeAiConfig({
    role: a.role,
    tone: a.tone,
    emoji: a.emoji,
    length: a.length,
    greeting: a.greeting,
    language: a.language,
    goal: a.goal ?? "",
    instructions: a.instructions ?? "",
    examples: Array.isArray(a.examples) ? a.examples : [],
    handoffRules: a.handoffRules ?? "",
    fallbackMessage: a.fallbackMessage ?? "",
    knowledgeAll: a.knowledgeAll,
    documentIds: docs.map((d) => d.id),
    useCatalog: a.useCatalog,
    usePromos: a.usePromos,
    businessInfo: businessFromEngine(a.businessInfo),
  });
  return { ...config, id: a.id, name: a.name, isActive: a.isActive, isDefault: a.isDefault };
}

// YYYY-MM-DD in WIB, for <input type="date">.
const wibDay = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(iso)) : "";

const fmtDate = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(iso)) : null;

export async function loadDocs(tenantId: string) {
  return db.query.knowledgeDocuments.findMany({
    where: eq(knowledgeDocuments.tenantId, tenantId),
    orderBy: [desc(knowledgeDocuments.createdAt)],
    columns: { id: true, title: true, status: true },
  });
}

export async function loadPromos(tenantId: string): Promise<PromoItem[]> {
  const list = await db.query.promos.findMany({ where: eq(promos.tenantId, tenantId), orderBy: [desc(promos.createdAt)] });
  const now = Date.now();
  return list.map((p) => {
    const start = p.startsAt ? new Date(p.startsAt).getTime() : null;
    const end = p.endsAt ? new Date(p.endsAt).getTime() : null;
    const state: PromoState = !p.isActive
      ? "nonaktif"
      : end !== null && end < now
        ? "berakhir"
        : start !== null && start > now
          ? "terjadwal"
          : "berjalan";
    const from = fmtDate(p.startsAt);
    const to = fmtDate(p.endsAt);
    return {
      id: p.id,
      title: p.title,
      description: p.description ?? "",
      code: p.code ?? "",
      startsAt: wibDay(p.startsAt),
      endsAt: wibDay(p.endsAt),
      isActive: p.isActive,
      period: from && to ? `${from} – ${to}` : to ? `s/d ${to}` : from ? `Mulai ${from}` : "Tanpa batas",
      state,
    };
  });
}

// Approved WA Official templates a broadcast can use (live from Meta).
export async function loadBroadcastTemplates(tenantId: string): Promise<BroadcastTemplates> {
  try {
    const { templates: all, errors } = await listWaTemplates(tenantId);
    const templates = all.filter((r) => r.status === "APPROVED").map((r) => ({
      name: r.name,
      body: r.body,
      language: r.language,
      channelId: r.channelId,
      variableCount: r.variableCount,
      examples: r.examples,
      headerFormat: r.headerFormat,
      headerText: r.headerText,
      footer: r.footer,
      buttons: r.buttons.map((b) => ({ type: b.type, text: b.text })),
      unsupported: hasUnfillableVars(r),
    }));
    return { templates, waiting: all.filter((r) => r.status === "PENDING").map((r) => r.channelId), failed: errors.length > 0 };
  } catch {
    return { templates: [], waiting: [], failed: true };
  }
}

/** Being sent, or due and about to be picked up by the worker. */
export function isSending(status: string, scheduledAt: string | null): boolean {
  return status === "running" || (status === "scheduled" && !!scheduledAt && Date.parse(scheduledAt) <= Date.now() + 60_000);
}

// Rows listed on a broadcast's page; its totals always count everyone.
export const MAX_RECIPIENT_ROWS = 1000;

// Broadcast page: every broadcast (flow and older wizard ones),
// newest first, with delivery and button-click totals from one grouped query.
export async function loadBroadcastHistory(tenantId: string): Promise<BroadcastRow[]> {
  const rows = await db.query.broadcasts.findMany({
    where: eq(broadcasts.tenantId, tenantId),
    orderBy: [desc(broadcasts.createdAt)],
    limit: 200,
    columns: { id: true, name: true, status: true, scheduledAt: true, createdAt: true, stats: true, flowId: true },
    with: { channel: { columns: { name: true, type: true } }, flow: { columns: { id: true, name: true } } },
  });
  if (rows.length === 0) return [];
  const n = (condition: string) => sql<number>`(count(*) filter (where ${sql.raw(condition)}))::int`;
  const totals = await db
    .select({
      id: broadcastRecipients.broadcastId,
      sent: n("status in ('sent','delivered')"),
      failed: n("status = 'failed'"),
      skipped: n("status = 'skipped_optout'"),
      pending: n("status = 'pending'"),
      clicks: n("clicked_button is not null"),
    })
    .from(broadcastRecipients)
    .where(
      and(
        eq(broadcastRecipients.tenantId, tenantId),
        inArray(broadcastRecipients.broadcastId, rows.map((r) => r.id)),
      ),
    )
    .groupBy(broadcastRecipients.broadcastId);
  const byId = new Map(totals.map((x) => [x.id, x]));
  return rows.map((b) => {
    const { id: _id, ...counts } = byId.get(b.id) ?? { id: b.id, sent: 0, failed: 0, skipped: 0, pending: 0, clicks: 0 };
    void _id;
    const error = (b.stats as { error?: unknown } | null)?.error;
    const when = b.scheduledAt ?? b.createdAt;
    return {
      id: b.id,
      name: b.name,
      status: b.status,
      channel: b.channel?.name ?? "—",
      channelType: b.channel?.type ?? "",
      flowId: b.flow?.id ?? null,
      flowName: b.flow?.name ?? null,
      when,
      ...counts,
      error: typeof error === "string" ? error : null,
      live: isSending(b.status, when),
    };
  });
}

// Who got a broadcast, failures first so they are seen without searching.
export async function loadBroadcastRecipients(tenantId: string, broadcastId: string): Promise<RecipientRow[]> {
  return db
    .select({
      id: broadcastRecipients.id,
      name: contacts.name,
      phone: contacts.phone,
      status: broadcastRecipients.status,
      error: broadcastRecipients.error,
      at: broadcastRecipients.updatedAt,
    })
    .from(broadcastRecipients)
    .innerJoin(contacts, eq(contacts.id, broadcastRecipients.contactId))
    .where(and(eq(broadcastRecipients.tenantId, tenantId), eq(broadcastRecipients.broadcastId, broadcastId)))
    .orderBy(sql`${broadcastRecipients.status} <> 'failed'`, asc(contacts.name), asc(broadcastRecipients.id))
    .limit(MAX_RECIPIENT_ROWS);
}

export type FaqRow = { id: string; question: string; answer: string; isActive: boolean; updatedAt: string };
export type UnansweredRow = { id: string; question: string; askCount: number; lastAskedAt: string; conversationId: string | null };

// Automation → Pengetahuan: everything the AI knows, plus what it could not answer.
export async function loadKnowledgeOverview(tenantId: string) {
  const [faqs, unanswered, docs, productCount] = await Promise.all([
    db.query.knowledgeFaqs.findMany({
      where: eq(knowledgeFaqs.tenantId, tenantId),
      orderBy: [desc(knowledgeFaqs.updatedAt)],
      columns: { id: true, question: true, answer: true, isActive: true, updatedAt: true },
      limit: 500,
    }),
    db.query.aiUnanswered.findMany({
      where: and(eq(aiUnanswered.tenantId, tenantId), eq(aiUnanswered.status, "open")),
      orderBy: [desc(aiUnanswered.askCount), desc(aiUnanswered.lastAskedAt)],
      columns: { id: true, question: true, askCount: true, lastAskedAt: true, conversationId: true },
      limit: 50,
    }),
    loadDocs(tenantId),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.active, true))),
  ]);
  return {
    faqs: faqs as FaqRow[],
    unanswered: unanswered as UnansweredRow[],
    docs,
    productCount: Number(productCount[0]?.n ?? 0),
  };
}
