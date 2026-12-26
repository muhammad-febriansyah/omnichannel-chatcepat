import Link from "next/link";
import { Lock, ArrowRight, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { T } from "@/components/t";
import { planWith } from "@/lib/entitlements";
import type { PlanFeature } from "@/lib/plan-config";

// Layar terkunci untuk fitur di luar paket tenant (lock sesuai pricing). Admin
// platform tak pernah melihat ini (hasFeature bypass). Arahkan upgrade ke /billing.
export async function PlanLock({
  title,
  feature,
  needs,
  description,
}: {
  title: string;
  feature: string;
  needs: PlanFeature[]; // any of these opens the page
  description?: string;
}) {
  const plan = await planWith(...needs);
  return (
    <div className="p-6">
      <PageHeader
        title={title}
        description={description ?? <T vars={{ feature }}>{"Fitur {feature} tersedia di paket lebih tinggi."}</T>}
      />
      <div className="mx-auto mt-10 flex max-w-md flex-col items-center gap-4 rounded-2xl border border-dashed border-border bg-muted/30 p-8 text-center">
        <span className="grid size-14 place-items-center rounded-2xl bg-brand-blue/10 text-brand-blue">
          <Lock className="size-7" />
        </span>
        <h2 className="text-lg font-bold text-foreground"><T vars={{ feature }}>{"Fitur {feature} terkunci"}</T></h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {plan ? (
            <T vars={{ feature, plan }}>{"{feature} tersedia mulai paket {plan}. Upgrade paket untuk membukanya."}</T>
          ) : (
            <T vars={{ feature }}>{"{feature} tidak termasuk paket Anda."}</T>
          )}
        </p>
        <Link
          href="/billing"
          className="mt-1 inline-flex h-10 items-center gap-1.5 rounded-full bg-brand-blue px-4 text-sm font-semibold text-white transition hover:opacity-90"
        >
          <Sparkles className="size-4" /> <T>Lihat Paket</T> <ArrowRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}
