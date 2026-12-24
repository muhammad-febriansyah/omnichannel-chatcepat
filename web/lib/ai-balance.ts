import "server-only";
import { and, desc, eq, gt, gte, isNull, or, sql } from "drizzle-orm";
import { db } from "./db";
import { aiCreditBuckets, aiCreditPacks, aiUsage } from "./db/schema";

export type AiBalance = {
  remaining: number;
  level: "empty" | "low" | null;
  monthlyAllowance: number;
  usedThisMonth: number;
  buckets: { id: string; source: string; total: number; used: number; expiresAt: string | null; note: string | null }[];
  usage30d: { feature: string; calls: number; charged: number }[];
};

// Start of the current month in WIB, as an ISO instant (matches the engine bucket key).
function wibMonthStart(): string {
  const now = new Date(Date.now() + 7 * 3_600_000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 7 * 3_600_000).toISOString();
}

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

// Same rule everywhere (dashboard banner and bell): "low" = 20% of the monthly allowance
// or less. A tenant without an allowance is measured against the top-ups it holds.
export function aiTokenLevel(remaining: number, monthlyAllowance: number, liveTotal = 0): "empty" | "low" | null {
  const base = monthlyAllowance || liveTotal;
  if (base <= 0) return null; // AI is not part of this plan
  if (remaining <= 0) return "empty";
  return remaining <= base * 0.2 ? "low" : null;
}

// Read-only view of a tenant's AI tokens. The engine creates this month's plan
// bucket on first use; until then the allowance is counted as available.
export async function loadAiRemaining(tenantId: string, monthlyAllowance: number) {
  const monthStart = wibMonthStart();
  const buckets = await db
    .select()
    .from(aiCreditBuckets)
    .where(
      and(
        eq(aiCreditBuckets.tenantId, tenantId),
        or(isNull(aiCreditBuckets.expiresAt), gt(aiCreditBuckets.expiresAt, sql`now()`)),
        // An expired subscription cannot use the plan's tokens (same rule as the engine).
        sql`not (${aiCreditBuckets.source} = 'plan' and exists (
          select 1 from tenants where id = ${tenantId} and plan_expires_at < now()))`,
      ),
    )
    .orderBy(aiCreditBuckets.expiresAt);
  const planBucket = buckets.find((b) => b.source === "plan" && b.periodStart && new Date(b.periodStart).toISOString() === monthStart);
  // The engine raises this month's bucket after a renewal or upgrade on the next AI use.
  const pending = Math.max(0, monthlyAllowance - (planBucket?.tokensTotal ?? 0));
  const remaining = buckets.reduce(
    (sum, b) => sum + Math.max(0, b.tokensTotal + (b === planBucket ? pending : 0) - b.tokensUsed),
    planBucket ? 0 : pending,
  );
  const liveTotal = buckets.reduce((sum, b) => sum + b.tokensTotal, 0);
  return { buckets, remaining, level: aiTokenLevel(remaining, monthlyAllowance, liveTotal) };
}

export async function loadAiBalance(tenantId: string, monthlyAllowance: number): Promise<AiBalance> {
  const monthStart = wibMonthStart();
  const [{ buckets, remaining, level }, usage, monthUse] = await Promise.all([
    loadAiRemaining(tenantId, monthlyAllowance),
    db
      .select({
        feature: aiUsage.feature,
        calls: sql<number>`count(*)::int`,
        charged: sql<number>`coalesce(sum(${aiUsage.chargedTokens}), 0)::bigint`,
      })
      .from(aiUsage)
      .where(and(eq(aiUsage.tenantId, tenantId), gte(aiUsage.createdAt, daysAgo(30))))
      .groupBy(aiUsage.feature),
    db
      .select({ n: sql<number>`coalesce(sum(${aiUsage.chargedTokens}), 0)::bigint` })
      .from(aiUsage)
      .where(and(eq(aiUsage.tenantId, tenantId), gte(aiUsage.createdAt, monthStart))),
  ]);
  return {
    remaining,
    level,
    monthlyAllowance,
    usedThisMonth: Number(monthUse[0]?.n ?? 0),
    buckets: buckets.map((b) => ({ id: b.id, source: b.source, total: b.tokensTotal, used: b.tokensUsed, expiresAt: b.expiresAt, note: b.note })),
    usage30d: usage.map((u) => ({ feature: u.feature, calls: u.calls, charged: Number(u.charged) })),
  };
}

export async function listTopupPacks() {
  return db.query.aiCreditPacks.findMany({
    where: eq(aiCreditPacks.isActive, true),
    orderBy: [aiCreditPacks.sortOrder, desc(aiCreditPacks.tokens)],
  });
}
