import type { Offer, Product } from "@/types/catalog";
import type { PhoneSkuEvidence } from "@/lib/matching/evidence";
import { parseExactPositiveDecimal } from "@/lib/catalog/attributes";
import { canUseOfferFact, canUseOfferForScore, classifyOfferProvenance } from "@/lib/catalog/provenance";
import { getScoreReadiness } from "@/lib/scoring/readiness";
import { resolveCategoryCapability } from "@/lib/search/category-context";
import { matchCategoryProduct } from "@/lib/matching/category-policy";

export type PriceObservation = Readonly<{
  categoryId: unknown;
  productId: string;
  variantId: string | null;
  amount: string | null;
  currency: string | null;
  kind: "unconditional" | "conditional" | "product_reference";
  conditions: readonly string[];
  basis: { objectKey: string; quantity: string; unit: "count" | "g" | "kg" } | null;
  observedAt: string | null;
  /** Legacy row modification time, never platform observation evidence. */
  recordedAt?: string | null;
  validUntil: string | null;
  origin: "catalog_record" | "live_reference" | "offline_fixture" | "unknown";
  catalogOffer?: Offer;
  skuEvidence?: PhoneSkuEvidence;
}>;
export type PriceUse = "referenceDisplay" | "catalogSort" | "catalogFilter" | "sameVariantComparison" | "compare" | "score" | "aiPriceFact";
export type PriceReason = "eligible" | "invalid_amount" | "unsupported_currency" | "category_unsupported" | "identity_conflict" | "basis_mismatch" | "invalid_quantity" | "conditional_price" | "reference_only" | "expired" | "invalid_time" | "source_not_admitted" | "sku_evidence_rejected" | "fact_not_ready" | "variant_unselected";
export type PriceEligibility = Readonly<{
  freshness: "fresh" | "expired" | "unknown" | "invalid";
  realtime: boolean;
  demonstration: boolean;
  skuAdmission: "not_supplied" | "rejected" | "contract_passed";
  uses: Record<PriceUse, { allowed: boolean; reason: PriceReason }>;
}>;
export type PriceContext = { product: Product; selectedVariantId: string | null; objectKey: string; now: string };

function money(amount: string | null) {
  return amount !== null && /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/.test(amount) ? parseExactPositiveDecimal(amount) : null;
}
function sameMoney(left: string | null, right: string | null): boolean {
  const l = money(left), r = money(right);
  return !!l && !!r && l.coefficient * r.scale === r.coefficient * l.scale;
}
function time(value: string | null): number | null {
  if (!value || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) return null;
  const n = Date.parse(value);
  return Number.isFinite(n) && new Date(n).toISOString().slice(0, 19) === value.slice(0, 19) ? n : null;
}
const units = { count: { dimension: "count", factor: 1 }, g: { dimension: "mass", factor: 1 }, kg: { dimension: "mass", factor: 1000 } } as const;
function quantity(q: { quantity: string; unit: "count" | "g" | "kg" }) {
  const n = parseExactPositiveDecimal(q.quantity);
  const unit = Object.hasOwn(units, q.unit) ? units[q.unit] : null;
  if (!n || !unit || (q.unit === "count" && n.coefficient % n.scale !== BigInt(0))) return null;
  return { ...n, ...unit };
}
/** Explicit compatibility with the legacy Catalog's implicit CNY/per-item model.
 * This is not a live adapter and does not verify the supplied server Offer. */
export function observeCatalogOffer(product: Product, offer: Offer): PriceObservation {
  return { categoryId: product.category === "phone" ? "phones" : product.category, productId: product.id, variantId: offer.variantId,
    amount: Number.isFinite(offer.price) ? String(offer.price) : null, currency: "CNY", kind: "unconditional", conditions: [],
    basis: { objectKey: "retail_item", quantity: "1", unit: "count" }, observedAt: null, recordedAt: offer.updatedAt || null, validUntil: null,
    origin: "catalog_record", catalogOffer: { ...offer } };
}
/** Pure use assessment. Supplied Offer provenance is not authentication. No IO. */
export function evaluatePriceObservation(price: PriceObservation, context: PriceContext): PriceEligibility {
  const observed = time(price.observedAt), until = time(price.validUntil), now = time(context.now);
  const invalid = now === null || (price.observedAt !== null && observed === null) || (price.validUntil !== null && until === null)
    || (observed !== null && now !== null && observed > now) || (until !== null && observed !== null && until < observed);
  const freshness: PriceEligibility["freshness"] = invalid ? "invalid" : until !== null && now !== null && until <= now ? "expired" : observed !== null && until !== null ? "fresh" : "unknown";
  const offer = price.origin === "catalog_record" ? price.catalogOffer : undefined;
  const demonstration = offer ? classifyOfferProvenance(offer).demonstration : false;
  const sku = price.skuEvidence ? matchCategoryProduct({ categoryId: price.categoryId, product: context.product, title: price.skuEvidence.attributes.model ?? "", skuEvidence: price.skuEvidence }) : null;
  const skuPassed = sku?.status === "matched" && sku.confirmedVariantId !== null && sku.confirmedVariantId === price.variantId && sameMoney(String(price.skuEvidence?.price?.amount), price.amount);
  const result: PriceEligibility = { freshness, demonstration, realtime: price.origin === "live_reference" && freshness === "fresh", skuAdmission: !sku ? "not_supplied" : skuPassed ? "contract_passed" : "rejected", uses: {} as PriceEligibility["uses"] };
  const category = resolveCategoryCapability(price.categoryId);
  const variant = context.product.variants.find((v) => v.id === price.variantId && v.productId === price.productId);
  const basisQuantity = price.basis && quantity(price.basis);
  let common: PriceReason | null = !money(price.amount) ? "invalid_amount" : price.currency !== "CNY" ? "unsupported_currency"
    : category.status !== "supported" || category.config.id !== "phones" ? "category_unsupported"
    : context.product.category !== "phone" || price.productId !== context.product.id ? "identity_conflict"
    : !price.basis || !context.objectKey.trim() || price.basis.objectKey !== context.objectKey ? "basis_mismatch"
    : !basisQuantity ? "invalid_quantity" : now === null ? "invalid_time"
    : price.variantId !== null && !variant ? "identity_conflict"
    : price.origin === "catalog_record" && (price.basis.unit !== "count" || basisQuantity.coefficient !== basisQuantity.scale) ? "basis_mismatch" : null;
  if (price.origin === "offline_fixture" || price.origin === "unknown") common ??= "source_not_admitted";
  const offerIdentityValid = offer && variant && offer.variantId === variant.id && variant.offers.some((o) => o.id === offer.id)
    && sameMoney(String(offer.price), price.amount);
  const useNames: PriceUse[] = ["referenceDisplay", "catalogSort", "catalogFilter", "sameVariantComparison", "compare", "score", "aiPriceFact"];
  for (const use of useNames) {
    let reason: PriceReason | null = common;
    if (!reason && use !== "referenceDisplay") {
      if (freshness === "expired") reason = "expired";
      else if (price.validUntil !== null && freshness === "invalid") reason = "invalid_time";
      else if (price.kind === "conditional" || price.conditions.length > 0) reason = "conditional_price";
      else if (price.kind === "product_reference") reason = "reference_only";
      else if (price.skuEvidence && !skuPassed) reason = "sku_evidence_rejected";
      else if (!offer) reason = "source_not_admitted"; // Current live-reference policy gains no new formal usage.
      else if (!offerIdentityValid) reason = "identity_conflict";
      else if ((use === "sameVariantComparison" || use === "compare") && (!context.selectedVariantId || context.selectedVariantId !== price.variantId)) reason = "variant_unselected";
      else {
        const usage = use === "catalogSort" ? "sort" : use === "catalogFilter" ? "filter" : use === "aiPriceFact" ? "ai" : use === "score" ? "score" : "compare";
        if (!canUseOfferFact(offer, "price", usage) || (use === "score" && (!canUseOfferForScore(offer) || !variant || getScoreReadiness(variant, offer).status !== "ready"))) reason = "fact_not_ready";
      }
    }
    if (!reason && use === "referenceDisplay" && price.origin === "catalog_record" && !offerIdentityValid) reason = "identity_conflict";
    result.uses[use] = { allowed: reason === null, reason: reason ?? "eligible" };
  }
  return { ...result, realtime: common === null && result.realtime };
}
/** Exact arithmetic only, never Product/SKU equivalence or use authorization. */
export function calculateUnitPrice(price: PriceObservation, per: { quantity: string; unit: "count" | "g" | "kg" }): { numerator: string; denominator: string; currency: "CNY"; qualification: "arithmetic_only"; per: { quantity: string; unit: "count" | "g" | "kg" }; objectKey: string } | null {
  const m = money(price.amount), q = price.basis && quantity(price.basis), p = quantity(per);
  if (!m || !q || !p || !price.basis?.objectKey.trim() || price.currency !== "CNY" || price.kind !== "unconditional" || price.conditions.length || q.dimension !== p.dimension) return null;
  let numerator = m.coefficient * q.scale * p.coefficient * BigInt(p.factor);
  let denominator = m.scale * q.coefficient * p.scale * BigInt(q.factor);
  let a = numerator, b = denominator;
  while (b !== BigInt(0)) { const remainder = a % b; a = b; b = remainder; }
  numerator /= a; denominator /= a;
  return { numerator: String(numerator), denominator: String(denominator), currency: "CNY", qualification: "arithmetic_only", per: { ...per }, objectKey: price.basis.objectKey };
}
