export const periodDays = (period: string): number => (period === "year" ? 365 : 30);

// `rate` converts the remaining time: 1 keeps it as it is, 0.5 halves it (new plan costs double).
export function subscriptionExpiry(current: string | null, period: string, now: number, rate = 1): string {
  const currentTime = current ? Date.parse(current) : 0;
  const left = Number.isFinite(currentTime) ? Math.max(currentTime - now, 0) * rate : 0;
  return new Date(Math.round(now + left) + periodDays(period) * 86_400_000).toISOString();
}
