import { createHash } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "./db";
import { tenants, users } from "./db/schema";
import { ACTING_TENANT_COOKIE, IMPERSONATE_COOKIE, SESSION_COOKIE, verifySession } from "./auth";
import { can, type Ability, type Role, type SessionUser } from "./rbac";
import { type TenantPlan } from "./plan";

export interface Session extends SessionUser {
  evaluatedAt: number;
  name: string;
  email: string;
  avatarUrl: string | null;
  tenantName: string | null;
  plan: TenantPlan | null; // paket EFEKTIF (lock fitur); "basic" bila langganan habis
  planExpiresAt: string | null; // tanggal berakhir langganan (null = tanpa batas)
  planExpired: boolean; // true bila plan_expires_at sudah lewat (efektif turun ke basic)
  planTrial: boolean; // masa trial Pro dari pendaftaran (belum pernah bayar)
  isPlatformAdmin: boolean;
  // admin platform god-mode: tenant yang sedang dilihat (impersonasi). null untuk client.
  actingTenantId: string | null;
  // admin platform sedang masuk sebagai tenant (operasikan menu omnichannel).
  impersonating: boolean;
}

// Short fingerprint of the stored password hash. It changes with the password, which
// is how a reset or a new password signs out every older session.
export function passwordVersion(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

// Baca sesi dari cookie JWT httpOnly. null = belum login.
export const getSession = cache(async (): Promise<Session | null> => {
  const store = await cookies();
  const payload = await verifySession(store.get(SESSION_COOKIE)?.value);
  if (!payload) return null;

  // Resolve current access on every request. A valid old cookie must not keep
  // a disabled/deleted user or a revoked role signed in for another week.
  const user = await db.query.users.findFirst({ where: eq(users.id, payload.sub) });
  if (!user || user.status !== "active") return null;
  if (payload.pv !== passwordVersion(user.passwordHash)) return null;

  const isPlatformAdmin = user.role === "admin";
  if (!isPlatformAdmin && !user.tenantId) return null;
  // admin platform tak punya tenant sendiri → pakai acting tenant (cookie), default tenant pertama.
  let tenantId = user.tenantId;
  let actingTenantId: string | null = null;
  if (isPlatformAdmin) {
    const cookieTenant = store.get(ACTING_TENANT_COOKIE)?.value || null;
    try {
      const acting = cookieTenant
        ? await db.query.tenants.findFirst({ where: eq(tenants.id, cookieTenant) })
        : await db.query.tenants.findFirst({ orderBy: asc(tenants.createdAt) });
      actingTenantId = acting?.id ?? null;
    } catch {
      actingTenantId = null;
    }
    tenantId = actingTenantId;
  }

  let tenantName: string | null = null;
  let plan: TenantPlan | null = null;
  let planExpiresAt: string | null = null;
  let planExpired = false;
  let planTrial = false;
  try {
    if (tenantId) {
      const t = await db.query.tenants.findFirst({ where: eq(tenants.id, tenantId) });
      if (!isPlatformAdmin && (!t || t.status !== "active")) return null;
      tenantName = t?.name ?? null;
      planExpiresAt = t?.planExpiresAt ?? null;
      planExpired = !!planExpiresAt && new Date(planExpiresAt).getTime() < Date.now();
      planTrial = (t?.settings as { trial?: unknown } | null)?.trial === true;
      // Lazy downgrade: langganan habis → paket efektif "basic" (lock ikut turun),
      // tanpa worker. plan_expires_at NULL = tanpa batas (tak pernah turun).
      plan = planExpired ? "basic" : ((t?.plan as TenantPlan) ?? null);
    }
  } catch {
    return null;
  }
  return {
    evaluatedAt: Date.now(),
    id: payload.sub,
    role: user.role as Role,
    tenantId,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl ?? null,
    tenantName,
    plan,
    planExpiresAt,
    planExpired,
    planTrial,
    isPlatformAdmin,
    actingTenantId,
    // Impersonasi aktif hanya bila admin DAN cookie ada DAN tenant target resolve.
    impersonating: isPlatformAdmin && !!store.get(IMPERSONATE_COOKIE)?.value && !!tenantId,
  };
});

// Wajib login — redirect ke /login kalau belum.
export async function requireSession(): Promise<Session> {
  const s = await getSession();
  // ?expired=1: the middleware only sees a valid signature and would bounce back here.
  if (!s) redirect("/login?expired=1");
  return s;
}

// Gating halaman server-side: wajib login + punya ability, else redirect.
// Penegakan baca (read) — mutasi tetap pakai requireAbility di Server Action.
export async function requirePageAbility(ability: Ability): Promise<Session> {
  const s = await requireSession();
  if (!can(s, ability)) redirect("/dashboard");
  return s;
}
