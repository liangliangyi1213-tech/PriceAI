import type { Product } from "@/types/catalog";
import type { AttributeBag, AttributeCatalogProduct, AttributeCatalogVariant, AttributeSchema, AttributeScope, AttributeValidation } from "@/types/catalog-attributes";
import { resolveCategoryCapability } from "@/lib/search/category-context";
import { validateAttributeSet } from "./attributes";

export const phoneAttributeSchema: AttributeSchema = {
  categoryId: "phones", version: 1,
  definitions: [
    { id: "phone.model", label: "完整型号", scope: "product", required: true, kind: "string", comparison: "exact" },
    { id: "phone.storage", label: "存储容量", scope: "variant", required: true, kind: "quantity", units: ["GB", "TB"], comparison: "exact" },
    { id: "phone.color", label: "颜色", scope: "variant", required: true, kind: "string", comparison: "exact" },
    { id: "phone.region", label: "地区版本", scope: "variant", required: true, kind: "string", comparison: "exact" },
    { id: "phone.condition", label: "成色", scope: "variant", required: true, kind: "enum", options: ["全新", "二手", "官翻"], comparison: "exact" },
  ],
};

/** Reuse K1-A; planned/all/unknown categories never acquire a phone schema. */
export function validateCatalogAttributes(categoryId: unknown, scope: AttributeScope, values: Readonly<Record<string, unknown>>): AttributeValidation {
  const category = resolveCategoryCapability(categoryId);
  if (category.status !== "supported" || category.config.id !== phoneAttributeSchema.categoryId) {
    return { valid: false, issues: [{ code: "unsupported_category" }] };
  }
  return validateAttributeSet(phoneAttributeSchema, scope, values);
}

/** Opt-in read projection only. Existing consumers/mapper retain the legacy object. */
export function projectLegacyPhoneProduct(product: Product): { ok: true; product: AttributeCatalogProduct } | { ok: false; reason: "invalid_attributes" | "identity_mismatch" | "unsupported_category" } {
  if (product.category !== "phone") return { ok: false, reason: "unsupported_category" };
  const attributes: AttributeBag = { "phone.model": { state: "known", kind: "string", value: product.name } };
  if (!validateCatalogAttributes("phones", "product", attributes).valid) return { ok: false, reason: "invalid_attributes" };
  const variants: AttributeCatalogVariant[] = [];
  const variantIds = new Set<string>();
  const offerIds = new Set<string>();
  for (const variant of product.variants) {
    if (!product.id || !variant.id || variant.productId !== product.id || variantIds.has(variant.id)) return { ok: false, reason: "identity_mismatch" };
    variantIds.add(variant.id);
    for (const offer of variant.offers) {
      if (!offer.id || offer.variantId !== variant.id || offerIds.has(offer.id)) return { ok: false, reason: "identity_mismatch" };
      offerIds.add(offer.id);
    }
    // Parse only the legacy structured storage field, never product/listing titles.
    const capacity = /^(\d+(?:\.\d+)?)\s*(GB|TB)$/.exec(variant.storage);
    if (!capacity) return { ok: false, reason: "invalid_attributes" };
    const variantAttributes: AttributeBag = {
      "phone.storage": { state: "known", kind: "quantity", amount: capacity[1], unit: capacity[2] as "GB" | "TB" },
      "phone.color": { state: "known", kind: "string", value: variant.color },
      "phone.region": { state: "known", kind: "string", value: variant.region },
      "phone.condition": { state: "known", kind: "enum", value: variant.condition },
    };
    if (!validateCatalogAttributes("phones", "variant", variantAttributes).valid) return { ok: false, reason: "invalid_attributes" };
    variants.push({
      id: variant.id, productId: variant.productId, attributes: variantAttributes,
      offers: variant.offers.map((offer) => ({ ...offer })),
      algorithmInputs: { policy: "phone_v1", performance: Number.isFinite(variant.performance) && variant.performance >= 0 && variant.performance <= 100 ? variant.performance : null },
    });
  }
  return { ok: true, product: {
    id: product.id, slug: product.slug, brand: product.brand, name: product.name, categoryId: "phones",
    description: product.description, image: product.image, displaySpecs: { ...product.specs },
    attributeSchemaVersion: phoneAttributeSchema.version, attributes, variants,
  } };
}
