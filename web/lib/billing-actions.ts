"use server";

import { uniqueSlug } from "@/lib/slug";
import { userError } from "@/lib/action-error";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "./db";
import { aiCreditPacks, plans, orders, tenants } from "./db/schema";
import { requireSession } from "./session";
import { requireAbility } from "./rbac";
import { createInvoice, type CreateInvoiceInput } from "./duitku";
import { allowAttempt } from "./rate-limit";
import { writeAudit } from "./audit";
import { CHANNEL_KINDS, PLAN_FEATURES, type PlanFeature, type PlanLimitsConfig } from "./plan-config";

export type Tier = "basic" | "pro" | "business" | "enterprise";

export interface PlanInput {
  tier: Tier;
  name: string;
  priceIdr: number;
  period: string; // month | year
  quota: number | null;
  description: string;
  features: string[];
  isActive: boolean;
  highlight: boolean;
  sortOrder: number;
  aiTokensMonthly: number;
  limits: PlanLimitsConfig;
  featureFlags: Record<PlanFeature, boolean>;
  flowNodes: string[] | null; // null = semua langkah flow
}

const lim = (n: number | null | undefined) => (n == null || Number.isNaN(n) ? null : Math.max(0, Math.round(n)));

function clean(input: PlanInput) {
  return {
    tier: input.tier,
    name: input.name.trim(),
    priceIdr: Math.max(0, Math.round(input.priceIdr || 0)),
    period: input.period === "year" ? "year" : "month",
    quota: input.quota == null || Number.isNaN(input.quota) ? null : Math.max(0, Math.round(input.quota)),
    description: input.description.trim() || null,
    features: (input.features ?? []).map((f) => f.trim()).filter(Boolean),
    isActive: !!input.isActive,
    highlight: !!input.highlight,
    sortOrder: Math.round(input.sortOrder || 0),
    aiTokensMonthly: Math.max(0, Math.round(input.aiTokensMonthly || 0)),
    limits: {
      maxChannels: lim(input.limits?.maxChannels),
      channels: Object.fromEntries(CHANNEL_KINDS.map((c) => [c.value, lim(input.limits?.channels?.[c.value])])),
      maxAgents: lim(input.limits?.maxAgents),
      maxKbDocs: lim(input.limits?.maxKbDocs),
      broadcastPerMonth: lim(input.limits?.broadcastPerMonth),
    },
    featureFlags: Object.fromEntries(PLAN_FEATURES.map((f) => [f.value, !!input.featureFlags?.[f.value]])),
    flowNodes: input.flowNodes === null ? null : [...new Set((input.flowNodes ?? []).map(String))],
  };
}

// --- Plan CRUD (super-admin; pricing global). RBAC tenant.manage (03). ---
export async function createPlan(input: PlanInput) {
  const session = await requireSession();
  requireAbility(session, "tenant.manage");
  const v = clean(input);
  if (!v.name) throw userError("Nama paket wajib diisi");
  const used = new Set((await db.select({ slug: plans.slug }).from(plans)).map((p) => p.slug));
  await db.insert(plans).values({ ...v, slug: await uniqueSlug(v.name, "paket", (s) => used.has(s)) });
  await writeAudit(session, { action: "plan.create", targetType: "plan", targetLabel: v.name });
  revalidatePath("/admin/plans");
  revalidatePath("/");
  redirect("/admin/plans");
}

export async function updatePlan(id: string, input: PlanInput) {
  const session = await requireSession();
  requireAbility(session, "tenant.manage");
  const v = clean(input);
  if (!v.name) throw userError("Nama paket wajib diisi");
  await db.update(plans).set({ ...v, updatedAt: new Date().toISOString() }).where(eq(plans.id, id));
  await writeAudit(session, { action: "plan.update", targetType: "plan", targetId: id, targetLabel: v.name });
  revalidatePath("/admin/plans");
  revalidatePath("/");
  redirect("/admin/plans");
}

export async function deletePlan(id: string) {
  const session = await requireSession();
  requireAbility(session, "tenant.manage");
  const p = await db.query.plans.findFirst({ where: eq(plans.id, id) });
  await db.delete(plans).where(eq(plans.id, id));
  await writeAudit(session, { action: "plan.delete", targetType: "plan", targetId: id, targetLabel: p?.name });
  revalidatePath("/admin/plans");
  revalidatePath("/");
}

export async function setPlanActive(id: string, active: boolean) {
  const session = await requireSession();
  requireAbility(session, "tenant.manage");
  await db.update(plans).set({ isActive: active, updatedAt: new Date().toISOString() }).where(eq(plans.id, id));
  revalidatePath("/admin/plans");
  revalidatePath("/");
}

function assertCheckoutAllowed(tenantId: string, priceIdr: number) {
  if (priceIdr <= 0) throw userError("Paket ini belum punya harga. Hubungi admin untuk berlangganan.");
  if (!allowAttempt(`checkout:${tenantId}`, 10, 3_600_000)) {
    throw userError("Terlalu banyak percobaan pembayaran. Coba lagi dalam satu jam.");
  }
}

// Invoice untuk order yang baru dibuat → redirect ke halaman bayar. Gagal = order ditutup.
async function payOrder(orderId: string, invoice: Omit<CreateInvoiceInput, "callbackUrl" | "returnUrl">): Promise<never> {
  const base = process.env.APP_BASE_URL ?? "http://localhost:3000";
  let inv;
  try {
    inv = await createInvoice({ ...invoice, callbackUrl: `${base}/api/duitku/callback`, returnUrl: `${base}/checkout/return` });
  } catch (e) {
    await db.update(orders).set({ status: "failed", updatedAt: new Date().toISOString() }).where(eq(orders.id, orderId));
    throw e;
  }
  await db
    .update(orders)
    .set({ duitkuReference: inv.reference, paymentUrl: inv.paymentUrl, updatedAt: new Date().toISOString() })
    .where(eq(orders.id, orderId));
  redirect(inv.paymentUrl);
}

// --- Checkout: buat order + invoice Duitku, lalu redirect ke halaman bayar. ---
// RBAC billing.tenant (admin). Order tenant-scoped, nilai paket di-snapshot.
export async function startCheckout(planId: string) {
  const session = await requireSession();
  requireAbility(session, "billing.tenant");
  if (!session.tenantId) throw userError("Tenant tidak ditemukan");

  const plan = await db.query.plans.findFirst({ where: and(eq(plans.id, planId), eq(plans.isActive, true)) });
  if (!plan) throw userError("Paket tidak ditemukan / tidak aktif");
  assertCheckoutAllowed(session.tenantId, plan.priceIdr);

  // ID order unik & tak tertebak (hindari koleksi/enumerasi) — crypto, bukan Math.random.
  const merchantOrderId = `CC-${crypto.randomUUID().replace(/-/g, "").slice(0, 18).toUpperCase()}`;

  const [order] = await db
    .insert(orders)
    .values({
      tenantId: session.tenantId,
      planId: plan.id,
      planName: plan.name,
      period: plan.period,
      tier: plan.tier,
      amountIdr: plan.priceIdr,
      merchantOrderId,
      status: "pending",
      customerName: session.name,
      customerEmail: session.email,
    })
    .returning({ id: orders.id });

  await payOrder(order.id, {
    merchantOrderId,
    amount: plan.priceIdr,
    productDetails: `ChatCepat ${plan.name} (${plan.period === "year" ? "tahunan" : "bulanan"})`,
    email: session.email,
    customerName: session.name,
  });
}

// --- Top-up token AI: order kind 'ai_topup' (nilai paket di-snapshot ke order). ---
export async function startTopup(packId: string) {
  const session = await requireSession();
  requireAbility(session, "billing.tenant");
  if (!session.tenantId) throw userError("Tenant tidak ditemukan");
  const pack = await db.query.aiCreditPacks.findFirst({ where: and(eq(aiCreditPacks.id, packId), eq(aiCreditPacks.isActive, true)) });
  if (!pack) throw userError("Paket top-up tidak ditemukan / tidak dijual");
  assertCheckoutAllowed(session.tenantId, pack.priceIdr);
  const tenant = await db.query.tenants.findFirst({ where: eq(tenants.id, session.tenantId), columns: { plan: true } });

  const merchantOrderId = `CT-${crypto.randomUUID().replace(/-/g, "").slice(0, 18).toUpperCase()}`;
  const [order] = await db
    .insert(orders)
    .values({
      tenantId: session.tenantId,
      planName: `Top-up ${pack.name}`,
      period: "once",
      tier: tenant?.plan ?? "basic",
      kind: "ai_topup",
      aiPackId: pack.id,
      aiTokens: pack.tokens,
      aiValidDays: pack.validDays,
      amountIdr: pack.priceIdr,
      merchantOrderId,
      status: "pending",
      customerName: session.name,
      customerEmail: session.email,
    })
    .returning({ id: orders.id });

  await payOrder(order.id, {
    merchantOrderId,
    amount: pack.priceIdr,
    productDetails: `ChatCepat Top-up ${pack.tokens.toLocaleString("id-ID")} token AI`,
    email: session.email,
    customerName: session.name,
  });
}

// Paket aktif untuk landing/billing (urut sort_order).
export async function listActivePlans() {
  return db.query.plans.findMany({
    where: eq(plans.isActive, true),
    orderBy: [asc(plans.sortOrder), asc(plans.priceIdr)],
  });
}

// Riwayat transaksi tenant (client). Scoped tenant dari sesi — JANGAN dari input.
export async function listOrders() {
  const session = await requireSession();
  requireAbility(session, "billing.tenant");
  if (!session.tenantId) return [];
  try {
    return await db.query.orders.findMany({
      where: eq(orders.tenantId, session.tenantId),
      orderBy: [desc(orders.createdAt)],
      limit: 100,
    });
  } catch {
    return [];
  }
}
