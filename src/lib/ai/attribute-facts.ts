import type { Product } from "@/types/catalog";
import type { AttributeBag } from "@/types/catalog-attributes";
import type { AttributeScope, AttributeValue } from "@/types/catalog-attributes";
import type { MatchEvidenceSource } from "@/lib/matching/evidence";
import type { PriceObservation } from "@/lib/pricing/observation";
import { phoneAttributeSchema, projectLegacyPhoneProduct } from "@/lib/catalog/phone-attributes";
import { compareAttributeValues, validateAttributeSet } from "@/lib/catalog/attributes";
import { canUseOfferFact, classifyOfferProvenance, getAiOfferFactReadiness, hasAnyAiOfferFact, type CanonicalOfferProvenance } from "@/lib/catalog/provenance";
import { resolveCategoryCapability } from "@/lib/search/category-context";
import { assessCatalogDecisionPrice, type CategoryDecisionStatus } from "@/lib/scoring/category-policy";
import { getScoreReadiness, isCatalogPerformanceReady } from "@/lib/scoring/readiness";
import { observeCatalogOffer, type PriceReason } from "@/lib/pricing/observation";
import type { ScoreReadiness } from "@/lib/scoring/types";

export type AiAttributeEvidence = { origin: "catalog_record" | "synthetic_fixture" | "untrusted"; source: MatchEvidenceSource; schemaVersion: number; productId: string; variantId: string; productAttributes: AttributeBag; variantAttributes: AttributeBag };
export function observeCatalogAttributes(product: Product, variantId: string): AiAttributeEvidence | null {
  const p = projectLegacyPhoneProduct(product);
  const v = p.ok ? p.product.variants.find((v) => v.id === variantId) : undefined;
  return p.ok && v ? { origin: "catalog_record", source: "structured", schemaVersion: p.product.attributeSchemaVersion, productId: product.id, variantId, productAttributes: p.product.attributes, variantAttributes: v.attributes } : null;
}
export type CategoryAiInput = { categoryId: unknown; product: Product; variantId: string; offerId: string; now: string; evidence?: AiAttributeEvidence; price?: PriceObservation };
type AttributeReason = "eligible" | "category_planned" | "category_unsupported" | "strategy_unavailable" | "identity_conflict" | "source_not_admitted" | "structured_required" | "unsupported_version" | "incomplete_attributes" | "attribute_conflict";
type AttributeAdmission = Readonly<{ allowed: boolean; reason: AttributeReason }>;
export type CategoryAttributeFacts = Readonly<{
  contractVersion: 1;
  categoryId: "phones";
  productId: string;
  variantId: string;
  identityKind: "catalog_variant";
  attributeSchemaVersion: number;
  evidenceVersion: number | null;
  provenance: CanonicalOfferProvenance;
  attributes: readonly { id: string; scope: AttributeScope; value: AttributeValue }[];
  offerFacts: { price: { amount: string; currency: "CNY" } | null; rating: number | null; sales: number | null; shipping: string | null; warranty: string | null };
  readiness: { attributes: AttributeAdmission; price: { allowed: boolean; reason: PriceReason }; rating: boolean; sales: boolean; shipping: boolean; warranty: boolean };
  algorithmInputs: { performance: number | null; performanceKind: "catalog_algorithm_input"; afterSales: ScoreReadiness["algorithmBasis"]["afterSales"] };
}>;
export type CategoryAiAssessment = Readonly<{
  status: CategoryDecisionStatus;
  reason: AttributeReason | "ready" | "facts_insufficient";
  facts: CategoryAttributeFacts | null;
  attributeAdmission: AttributeAdmission;
  priceAdmission: { allowed: boolean; reason: PriceReason };
}>;

// Formatting only, after exact validation: no Number coercion, rounding or unit inference.
function canonicalDecimal(value: string): string {
  return value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value;
}
function semanticAttribute(value: AttributeValue): AttributeValue {
  return value.state === "known" && value.kind === "quantity"
    ? { ...value, amount: canonicalDecimal(value.amount) } : structuredClone(value);
}

/** Offline snapshot only: no generation, cache read/write, recommendations or SKU confirmation.
 * Catalog attributes are descriptive facts, never proof of a supplier SKU.
 * No free-form specs, provider indicators, fit/health/efficacy claims are projected.
 * Callers must supply trusted server Catalog records; labels are not authentication. */
export function buildCategoryAttributeFacts(input: CategoryAiInput): CategoryAiAssessment {
  const deny = (status: CategoryDecisionStatus, reason: AttributeReason): CategoryAiAssessment => ({ status, reason, facts: null,
    attributeAdmission: { allowed: false, reason }, priceAdmission: { allowed: false, reason: "source_not_admitted" } });
  const category = resolveCategoryCapability(input.categoryId);
  if (category.status === "planned") return deny("not_applicable", "category_planned");
  if (category.status !== "supported") return deny("unsupported", "category_unsupported");
  if (category.config.id !== "phones" || category.config.capabilities.aiFactsPolicy !== "catalog_facts") return deny("not_applicable", "strategy_unavailable");
  const variants = input.product.variants.filter((v) => v.id === input.variantId && v.productId === input.product.id);
  if (input.product.category !== "phone" || variants.length !== 1) return deny("insufficient_data", "identity_conflict");
  const variant = variants[0];
  const offers = variant.offers.filter((o) => o.id === input.offerId && o.variantId === variant.id);
  if (offers.length !== 1) return deny("insufficient_data", "identity_conflict");
  const offer = offers[0];
  const readiness = getAiOfferFactReadiness(offer);
  if (!hasAnyAiOfferFact(readiness)) return deny("insufficient_data", "source_not_admitted");
  const price = input.price ?? observeCatalogOffer(input.product, offer);
  const priceAdmission = assessCatalogDecisionPrice(price, input.product, variant.id, offer, input.now).uses.aiPriceFact;
  const evidence = input.evidence;
  const projected = projectLegacyPhoneProduct(input.product);
  const target = projected.ok ? projected.product.variants.find((v) => v.id === variant.id) : undefined;
  let reason: AttributeReason = "eligible";
  if (!evidence || evidence.origin !== "catalog_record") reason = "source_not_admitted";
  else if (evidence.source !== "structured") reason = "structured_required";
  else if (evidence.productId !== input.product.id || evidence.variantId !== variant.id) reason = "identity_conflict";
  else if (evidence.schemaVersion !== phoneAttributeSchema.version) reason = "unsupported_version";
  else if (!projected.ok || !target) reason = "incomplete_attributes";
  else {
    const scopes = ["product", "variant"] as const;
    const supplied = { product: evidence.productAttributes, variant: evidence.variantAttributes };
    const expected = { product: projected.product.attributes, variant: target.attributes };
    if (scopes.some((scope) => Object.values(supplied[scope]).some((v) => v.state === "conflict"))) reason = "attribute_conflict";
    else if (scopes.some((scope) => !validateAttributeSet(phoneAttributeSchema, scope, supplied[scope]).valid)) reason = "incomplete_attributes";
    else if (phoneAttributeSchema.definitions.some((d) => compareAttributeValues(d, expected[d.scope][d.id], supplied[d.scope][d.id]) !== "equal")) reason = "attribute_conflict";
  }
  const attributeAdmission: AttributeAdmission = { allowed: reason === "eligible", reason };
  // Always project canonical target values, not arbitrary caller payload/labels.
  const attributes = attributeAdmission.allowed && projected.ok && target ? phoneAttributeSchema.definitions.map((d) => ({
    id: d.id, scope: d.scope, value: semanticAttribute((d.scope === "product" ? projected.product.attributes : target.attributes)[d.id]),
  })).sort((a, b) => a.id.localeCompare(b.id, "en")) : [];
  const facts: CategoryAttributeFacts = {
    contractVersion: 1, categoryId: "phones", productId: input.product.id, variantId: variant.id, identityKind: "catalog_variant",
    attributeSchemaVersion: phoneAttributeSchema.version, evidenceVersion: evidence?.schemaVersion ?? null, provenance: classifyOfferProvenance(offer), attributes,
    offerFacts: { price: priceAdmission.allowed ? { amount: canonicalDecimal(price.amount!), currency: "CNY" } : null,
      rating: readiness.rating ? offer.rating : null, sales: readiness.sales ? offer.sales : null,
      shipping: canUseOfferFact(offer, "shipping", "ai") ? offer.shipping : null, warranty: readiness.afterSales ? offer.warranty : null },
    readiness: { attributes: attributeAdmission, price: priceAdmission, rating: readiness.rating, sales: readiness.sales,
      shipping: canUseOfferFact(offer, "shipping", "ai"), warranty: readiness.afterSales },
    algorithmInputs: { performance: isCatalogPerformanceReady(variant.performance) ? variant.performance : null,
      performanceKind: "catalog_algorithm_input", afterSales: structuredClone(getScoreReadiness(variant, undefined).algorithmBasis.afterSales) },
  };
  const hasFacts = attributes.length > 0 || Object.values(facts.offerFacts).some((value) => value !== null);
  return { status: hasFacts && attributeAdmission.allowed ? "supported" : "insufficient_data",
    reason: hasFacts && attributeAdmission.allowed ? "ready" : "facts_insufficient", facts: hasFacts ? facts : null, attributeAdmission, priceAdmission };
}
