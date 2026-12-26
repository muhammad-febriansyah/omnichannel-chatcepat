import { ProductForm } from "@/components/app/product-form";
import { requirePageFeature } from "@/lib/entitlements";
import { requirePageAbility } from "@/lib/session";

export default async function NewProductPage() {
  await requirePageFeature(await requirePageAbility("product.manage"), "/products", "catalog");
  return <ProductForm mode="create" />;
}
