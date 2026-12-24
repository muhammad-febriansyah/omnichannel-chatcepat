import "server-only";
import { timingSafeEqual } from "node:crypto";

// X-Service-Token of the gateway/engine, compared in constant time. Unset = refuse all.
export function validServiceToken(got: string | null): boolean {
  const expected = process.env.SERVICE_TOKEN;
  if (!expected || !got) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
