// Temporary: landing page samples to choose from. Local only, 404 in production.
import Link from "next/link";
import { notFound } from "next/navigation";
import { listActivePlans } from "@/lib/billing-actions";
import { getPublicWebSettings } from "@/lib/web-settings-server";
import { FALLBACK_PLANS, type SamplePlan } from "@/components/landing-samples/content";
import { LandingSatu } from "@/components/landing-samples/v2/satu";
import { LandingSebelum } from "@/components/landing-samples/v2/sebelum";
import { LandingUsaha } from "@/components/landing-samples/v2/usaha";
import { cn } from "@/lib/utils";

const SAMPLES = [
  { name: "Satu Inbox", View: LandingSatu },
  { name: "Sebelum Sesudah", View: LandingSebelum },
  { name: "Pilih Usaha", View: LandingUsaha },
];

async function loadPlans(): Promise<SamplePlan[]> {
  try {
    const timeout = new Promise<SamplePlan[]>((resolve) => setTimeout(() => resolve([]), 1500));
    const plans = await Promise.race([listActivePlans(), timeout]);
    return plans.length ? plans : FALLBACK_PLANS;
  } catch {
    return FALLBACK_PLANS;
  }
}

export default async function LandingSamplePage({ params }: { params: Promise<{ variant: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { variant } = await params;
  const index = Number(variant) - 1;
  const sample = SAMPLES[index];
  if (!sample) notFound();
  const [ws, plans] = await Promise.all([getPublicWebSettings(), loadPlans()]);

  return (
    <>
      <nav aria-label="Contoh desain" className="fixed bottom-4 left-4 z-50 flex gap-1 rounded-lg bg-black p-1 text-sm text-white">
        {SAMPLES.map((s, i) => (
          <Link key={s.name} href={`/preview/landing/${i + 1}`} className={cn("rounded-md px-3 py-1.5", i === index ? "bg-white font-semibold text-black" : "hover:bg-white/15")}>
            {i + 1}<span className="max-sm:sr-only">. {s.name}</span>
          </Link>
        ))}
      </nav>
      <sample.View ws={ws} plans={plans} />
    </>
  );
}
