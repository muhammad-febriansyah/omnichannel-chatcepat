import { PageHeader } from "@/components/app/page-header";
import { TutorialPlayer } from "@/components/app/tutorial-player";
import { requireSession } from "@/lib/session";

export default async function TutorialPage() {
  await requireSession();
  return (
    <div className="flex flex-col p-4 sm:p-6">
      <PageHeader title="Tutorial" description="Tonton semuanya dalam 3,5 menit, atau klik bagian yang ingin dipelajari." />
      <TutorialPlayer />
    </div>
  );
}
