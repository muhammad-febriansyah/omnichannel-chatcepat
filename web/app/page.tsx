import { listActivePlans } from "@/lib/billing-actions";
import { getPublicWebSettings, siteBaseUrl } from "@/lib/web-settings-server";
import { SiteJsonLd, SiteTracking } from "@/components/landing/site-meta";
import { FALLBACK_PLANS, type SamplePlan } from "@/components/landing-samples/content";
import { LandingSatu } from "@/components/landing-samples/v2/satu";

// The image is built without a database, so a static page would ship without prices.
export const dynamic = "force-dynamic";

// Without a limit the driver keeps a visitor waiting 30 seconds while the database is down.
const PLANS_TIMEOUT_MS = 2_000;

async function loadPlans(): Promise<SamplePlan[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const rows = await Promise.race([
      listActivePlans(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("plans timeout")), PLANS_TIMEOUT_MS);
      }),
    ]);
    // Only what the price list shows: these props are sent to the browser.
    return rows.map(({ id, tier, name, description, priceIdr, period, highlight, features, limits, featureFlags, aiTokensMonthly }) => ({
      id, tier, name, description, priceIdr, period, highlight, features, limits, featureFlags, aiTokensMonthly,
    }));
  } catch {
    // Landing tetap tampil walau DB tidak tersedia. Harga contoh hanya untuk development.
    return process.env.NODE_ENV === "development" ? FALLBACK_PLANS : [];
  } finally {
    clearTimeout(timer);
  }
}

export default async function Home() {
  const [plans, ws] = await Promise.all([loadPlans(), getPublicWebSettings()]);

  return (
    <>
      <LandingSatu ws={ws} plans={plans} />
      <SiteJsonLd ws={ws} baseUrl={siteBaseUrl()} />
      <SiteTracking ws={ws} />
    </>
  );
}
