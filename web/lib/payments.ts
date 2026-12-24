import "server-only";
import { and, desc, eq, gte, isNotNull, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { aiCreditBuckets, orders, plans, tenants } from "@/lib/db/schema";
import { checkTransaction } from "@/lib/duitku";
import { allowAttempt } from "@/lib/rate-limit";
import { recordReferralCommission } from "@/lib/referral";
import { periodDays, subscriptionExpiry } from "@/lib/subscription";

export type SettleResult = "paid" | "pending" | "failed" | "not_found" | "mismatch" | "unavailable";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * How much of the remaining time survives a change of plan: old price per day / new price
 * per day. Without this a cheap year of Basic plus one month of Pro would be a year of Pro.
 * Renewing, or going monthly ↔ yearly within a tier, keeps every day.
 */
async function switchRate(
  tx: Tx,
  tenant: { id: string; plan: string; planId: string | null },
  order: { id: string; tier: string; planId: string | null; period: string; amountIdr: number },
): Promise<number> {
  if (tenant.plan === order.tier && (!tenant.planId || tenant.planId === order.planId)) return 1;
  // What the tenant really paid, not today's list price.
  // shortcut: all remaining days count at the last order's price, split per order if tenants stack monthly on yearly.
  let [old] = await tx.select({ price: orders.amountIdr, period: orders.period }).from(orders)
    .where(and(eq(orders.tenantId, tenant.id), eq(orders.kind, "plan"), eq(orders.status, "paid"), eq(orders.tier, tenant.plan as typeof orders.$inferSelect.tier), ne(orders.id, order.id)))
    .orderBy(desc(orders.paidAt)).limit(1);
  if (!old && tenant.planId) {
    [old] = await tx.select({ price: plans.priceIdr, period: plans.period }).from(plans).where(eq(plans.id, tenant.planId));
  }
  if (!old || old.price <= 0) return 1; // set by an admin, no known price: keep the days
  if (tenant.plan === order.tier && old.period !== order.period) return 1;
  return old.price / periodDays(old.period) / (order.amountIdr / periodDays(order.period));
}

/**
 * Bring one order in line with what Duitku says about it, and activate what was bought.
 * The only place that marks an order paid. Safe to call repeatedly and in parallel.
 * `callback` = the fields Duitku posted, kept for the record only.
 */
export async function settleOrder(merchantOrderId: string, callback: Record<string, unknown> = {}): Promise<SettleResult> {
  const status = await checkTransaction(merchantOrderId);
  if (!status) return "unavailable";

  return db.transaction(async (tx) => {
    // Serialize duplicate callbacks, including callbacks handled by different workers.
    const [order] = await tx.select({ id: orders.id, tenantId: orders.tenantId, status: orders.status, amountIdr: orders.amountIdr, duitkuReference: orders.duitkuReference, tier: orders.tier, period: orders.period, planName: orders.planName, planId: orders.planId, kind: orders.kind, aiTokens: orders.aiTokens, aiValidDays: orders.aiValidDays }).from(orders)
      .where(eq(orders.merchantOrderId, merchantOrderId)).for("update");
    if (!order) return "not_found";
    if (order.status === "paid") return "paid";
    if (status.amount !== order.amountIdr || (order.duitkuReference && status.reference !== order.duitkuReference)) {
      console.error(`payment ${merchantOrderId}: amount or reference differs from the order, not activated`);
      return "mismatch";
    }
    const now = new Date();
    if (status.code === "01") return "pending";
    if (status.code === "02") {
      if (order.status === "pending") {
        await tx.update(orders).set({ status: "failed", raw: callback, updatedAt: now.toISOString() }).where(eq(orders.id, order.id));
      }
      return "failed";
    }

    await tx.update(orders).set({
      status: "paid", duitkuReference: status.reference || order.duitkuReference,
      paymentMethod: typeof callback.paymentCode === "string" && callback.paymentCode ? callback.paymentCode : null,
      paidAt: now.toISOString(), raw: callback, updatedAt: now.toISOString(),
    }).where(eq(orders.id, order.id));

    if (order.kind === "ai_topup") {
      // Top-up token AI: one bucket per paid order (unique index → idempotent).
      await tx.insert(aiCreditBuckets).values({
        tenantId: order.tenantId,
        source: "topup",
        tokensTotal: order.aiTokens ?? 0,
        expiresAt: new Date(now.getTime() + (order.aiValidDays ?? 30) * 86_400_000).toISOString(),
        orderId: order.id,
        note: "Top-up token AI",
      }).onConflictDoNothing();
      return "paid";
    }

    // Different orders for one tenant must not overwrite each other's extension.
    const [tenant] = await tx.select({ id: tenants.id, plan: tenants.plan, planId: tenants.planId, planExpiresAt: tenants.planExpiresAt, settings: tenants.settings }).from(tenants)
      .where(eq(tenants.id, order.tenantId)).for("update");
    await tx.update(tenants).set({
      plan: order.tier,
      planId: order.planId,
      // A trial's remaining days don't carry over: paid time starts now.
      planExpiresAt: subscriptionExpiry(
        (tenant.settings as { trial?: unknown } | null)?.trial === true ? null : tenant.planExpiresAt,
        order.period,
        now.getTime(),
        await switchRate(tx, tenant, order),
      ),
      settings: { ...((tenant.settings as Record<string, unknown> | null) ?? {}), trial: false },
      updatedAt: now.toISOString(),
    }).where(eq(tenants.id, order.tenantId));
    // First paid plan of a referred tenant → commission for the referrer (same transaction).
    await recordReferralCommission(tx, order, now);
    return "paid";
  });
}

/** Settle one open order (default: the tenant's newest), in case Duitku's callback never arrived. */
export async function settleOpenOrder(tenantId: string, merchantOrderId?: string): Promise<void> {
  const open = await db.query.orders.findFirst({
    columns: { merchantOrderId: true },
    where: and(
      eq(orders.tenantId, tenantId), eq(orders.status, "pending"), isNotNull(orders.duitkuReference),
      merchantOrderId ? eq(orders.merchantOrderId, merchantOrderId) : undefined,
      gte(orders.createdAt, new Date(Date.now() - 3 * 86_400_000).toISOString()),
    ),
    orderBy: [desc(orders.createdAt)],
  });
  if (!open || !allowAttempt(`settle:${tenantId}`, 10, 60_000)) return;
  try {
    await settleOrder(open.merchantOrderId);
  } catch (e) {
    console.error("settleOpenOrder failed", e); // the page must still open
  }
}
