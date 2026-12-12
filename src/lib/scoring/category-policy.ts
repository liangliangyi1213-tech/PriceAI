import type { Offer, Product } from "@/types/catalog";
import { evaluatePriceObservation, observeCatalogOffer, type PriceObservation } from "@/lib/pricing/observation";
import { resolveCategoryCapability } from "@/lib/search/category-context";
import { scoreVariant } from "./value-score";
import type { VariantScore } from "./types";

export type CategoryScoreInput = { categoryId: unknown; product: Product; variantId: string; now: string; prices?: readonly PriceObservation[] };
export type CategoryDecisionStatus = "supported" | "unsupported" | "not_applicable" | "insufficient_data";
export type CategoryScoreResult = Readonly<{
  status: CategoryDecisionStatus;
  reason: "ready" | "category_planned" | "category_unsupported" | "strategy_unavailable" | "identity_conflict" | "facts_insufficient";
  total: number | null;
  score: VariantScore | null;
}>;

/** Reassess K2-B against the actual server Catalog Offer, never a supplied source label.
 * This is still a pure server-input contract, not authentication or a live adapter. */
export function assessCatalogDecisionPrice(price: PriceObservation, product: Product, variantId: string, offer: Offer, now: string) {
  const bound = price.origin === "catalog_record" && price.catalogOffer?.id === offer.id
    && price.productId === product.id && price.variantId === variantId;
  return evaluatePriceObservation({ ...price, origin: bound ? "catalog_record" : "unknown", catalogOffer: bound ? offer : undefined },
    { product, selectedVariantId: variantId, objectKey: "retail_item", now });
}

/** Opt-in dispatcher only. The phone formula, weights and production callers stay unchanged. */
export function scoreCategoryVariant(input: CategoryScoreInput): CategoryScoreResult {
  const refuse = (status: CategoryDecisionStatus, reason: CategoryScoreResult["reason"]): CategoryScoreResult => ({ status, reason, total: null, score: null });
  const category = resolveCategoryCapability(input.categoryId);
  if (category.status === "planned") return refuse("not_applicable", "category_planned");
  if (category.status !== "supported") return refuse("unsupported", "category_unsupported");
  if (category.config.id !== "phones" || category.config.capabilities.scorePolicy !== "phone_v1") return refuse("not_applicable", "strategy_unavailable");
  const variants = input.product.variants.filter((v) => v.id === input.variantId && v.productId === input.product.id);
  if (input.product.category !== "phone" || variants.length !== 1) return refuse("insufficient_data", "identity_conflict");
  const variant = variants[0];
  if (new Set(variant.offers.map((o) => o.id)).size !== variant.offers.length) return refuse("insufficient_data", "identity_conflict");
  const offers = variant.offers.filter((offer) => {
    if (offer.variantId !== variant.id) return false;
    const prices = input.prices === undefined ? [observeCatalogOffer(input.product, offer)] : input.prices.filter((p) => p.catalogOffer?.id === offer.id);
    return prices.length === 1 && assessCatalogDecisionPrice(prices[0], input.product, variant.id, offer, input.now).uses.score.allowed;
  });
  const score = scoreVariant({ ...variant, offers });
  return { status: score.total === null ? "insufficient_data" : "supported", reason: score.total === null ? "facts_insufficient" : "ready", total: score.total, score };
}
