import { requirePageFeature } from "@/lib/entitlements";
import { requirePageAbility } from "@/lib/session";
import { TableImport } from "@/components/app/knowledge/table-import";

export default async function ImportFaqsPage() {
  await requirePageFeature(await requirePageAbility("knowledge.manage"), "/flows", "automation", "broadcast");
  return <TableImport kind="faqs" />;
}
