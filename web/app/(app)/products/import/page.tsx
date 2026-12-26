import { requirePageFeature } from "@/lib/entitlements";
import { requirePageAbility } from "@/lib/session";
import { TableImport } from "@/components/app/knowledge/table-import";

export default async function ImportProductsPage() {
  await requirePageFeature(await requirePageAbility("product.manage"), "/products", "catalog");
  return <TableImport kind="products" />;
}
