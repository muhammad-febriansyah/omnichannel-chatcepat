import { PageHeader } from "@/components/app/page-header";
import { TutorialPlayer } from "@/components/app/tutorial-player";
import { menuFeatures } from "@/lib/entitlements";
import { activeHref, navFor } from "@/lib/nav";
import { requireSession } from "@/lib/session";
import { TUTORIAL_CHAPTERS } from "@/lib/tutorial";

export default async function TutorialPage() {
  const session = await requireSession();
  const menu = navFor({ role: session.role, features: await menuFeatures(session), impersonating: session.impersonating });
  return (
    <div className="flex flex-col p-4 sm:p-6">
      <PageHeader title="Tutorial" description="Tonton semuanya dalam 4,5 menit, atau klik bagian yang ingin dipelajari." />
      <TutorialPlayer open={TUTORIAL_CHAPTERS.map((c) => !!activeHref(menu, c.href.split("?")[0]))} />
    </div>
  );
}
