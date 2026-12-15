import type { Product } from "@/types/catalog";
import { scoreCategoryVariant } from "./category-policy";
/** Consumer Catalog entry only. Raw phone engine remains available to the
 * unchanged legacy AI snapshot until its separately approved integration. */
export function scoreCatalogVariant(product: Product, variantId: string | undefined) {
  return scoreCategoryVariant({ categoryId: product.category === "phone" ? "phones" : product.category,
    product, variantId: variantId ?? "", now: new Date().toISOString() });
}
