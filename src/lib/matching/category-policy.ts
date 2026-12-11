import type { Product } from "@/types/catalog";
import { resolveCategoryCapability } from "@/lib/search/category-context";
import { matchPhoneCatalogProductIdentity } from "@/lib/search/catalog-query-match";
import { matchPhoneSkuEvidence, matchVariantEvidence } from "./evidence";
import type { PhoneSkuEvidence, PhoneSkuEvidenceReason, PhoneSkuEvidenceResult, ProductMatchResult, VariantMatchResult } from "./evidence";

export type CategoryMatchInput = Readonly<{ categoryId: unknown; product: Product; title: string; skuEvidence?: PhoneSkuEvidence }>;
export type CategoryMatchResult = Readonly<{
  status: "matched" | "rejected" | "planned" | "unsupported";
  reason: PhoneSkuEvidenceReason | "category_planned" | "category_unsupported" | "strategy_unavailable" | "category_mismatch" | "product_not_matched" | "product_ambiguous";
  productMatch: ProductMatchResult | null;
  attributeMatch: VariantMatchResult | null;
  skuMatch: PhoneSkuEvidenceResult | null;
  confirmedVariantId: string | null;
  unconditionalSkuPrice: number | null;
}>;

/**
 * Pure, opt-in assessment of ONE explicit Catalog target, not a candidate search
 * or global uniqueness proof. Product matching retains legacy broad-query rules.
 * Attribute matches are diagnostic only; confirmed identity/price require the
 * complete SKU contract. No provenance, freshness, Score/AI or Sync permission
 * is granted here. No production callers are wired in K2-A1.
 */
export function matchCategoryProduct(input: CategoryMatchInput): CategoryMatchResult {
  const empty = { productMatch: null, attributeMatch: null, skuMatch: null, confirmedVariantId: null, unconditionalSkuPrice: null };
  const category = resolveCategoryCapability(input.categoryId);
  if (category.status === "planned") return { ...empty, status: "planned", reason: "category_planned" };
  if (category.status !== "supported") return { ...empty, status: "unsupported", reason: "category_unsupported" };
  // Strategy selection comes from K1-A, not a second category registry.
  if (category.config.id !== "phones" || category.config.matcher !== "phone" || category.config.capabilities.variantEvidence !== "phone") {
    return { ...empty, status: "unsupported", reason: "strategy_unavailable" };
  }
  if (input.product.category !== "phone") return { ...empty, status: "rejected", reason: "category_mismatch" };
  const productMatch = matchPhoneCatalogProductIdentity(input.product, input.title);
  if (productMatch.status !== "matched") return { ...empty, productMatch, status: "rejected", reason: productMatch.status === "ambiguous" ? "product_ambiguous" : "product_not_matched" };
  const evidence: PhoneSkuEvidence = input.skuEvidence ?? { source: "none", attributes: {} };
  const { storage, color, region, condition } = evidence.attributes;
  const attributeMatch = matchVariantEvidence(input.product.variants.filter((variant) => variant.productId === input.product.id), {
    source: evidence.source, attributes: { storage, color, region, condition: condition as Product["variants"][number]["condition"] },
  });
  const skuMatch = matchPhoneSkuEvidence(input.product, evidence);
  if (skuMatch.reason !== "ready") return { ...empty, productMatch, attributeMatch, skuMatch, status: "rejected", reason: skuMatch.reason };
  return { status: "matched", reason: "ready", productMatch, attributeMatch, skuMatch,
    confirmedVariantId: skuMatch.variantMatch.variantId, unconditionalSkuPrice: skuMatch.comparablePrice };
}
