import { requirePageFeature } from "@/lib/entitlements";
import { requirePageAbility } from "@/lib/session";
import { DocForm } from "@/components/app/knowledge/doc-form";

export default async function NewDocPage() {
  await requirePageFeature(await requirePageAbility("knowledge.manage"), "/flows", "automation", "broadcast");
  return <DocForm />;
}
