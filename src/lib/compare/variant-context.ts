import type { Product } from "@/types/catalog";

/** Shared existing identity rule: one Variant, owned by this Product. */
export function resolveCatalogVariant(product: Product, id: string | undefined) {
  const matches = product.variants.filter((variant) => variant.id === id && variant.productId === product.id);
  return matches.length === 1 ? matches[0] : undefined;
}
