import "server-only";
import { headers } from "next/headers";

// Fixed-window counters for public forms (login, register, forgot password, opt-in).
// shortcut: kept in this process's memory, move to Redis once web runs more than one instance.
const windows = new Map<string, { count: number; resetAt: number }>();
const MAX_KEYS = 10_000;

// Count one attempt. false = over the limit for this window.
export function allowAttempt(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const current = windows.get(key);
  if (current && current.resetAt > now) return ++current.count <= limit;
  if (windows.size >= MAX_KEYS) {
    for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
    // Still full (flood of distinct keys): drop the oldest one.
    if (windows.size >= MAX_KEYS) windows.delete(windows.keys().next().value!);
  }
  windows.set(key, { count: 1, resetAt: now + windowMs });
  return true;
}

export function clearAttempts(key: string): void {
  windows.delete(key);
}

const PRIVATE_IP = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|::ffff:|f[cd])/i;

// The right-most public address in X-Forwarded-For is the one our own proxy added;
// anything left of it can be typed by the visitor. null = no proxy header, so callers
// skip the per-IP limit instead of putting every visitor in one bucket.
export async function clientIp(): Promise<string | null> {
  const chain = ((await headers()).get("x-forwarded-for") ?? "").split(",").map((s) => s.trim());
  return chain.reverse().find((ip) => ip && !PRIVATE_IP.test(ip)) ?? null;
}

// Per-IP limit. Generous on purpose: many phones share one mobile-carrier address.
export async function allowIp(action: string, limit: number, windowMs: number): Promise<boolean> {
  const ip = await clientIp();
  return !ip || allowAttempt(`${action}:ip:${ip}`, limit, windowMs);
}
