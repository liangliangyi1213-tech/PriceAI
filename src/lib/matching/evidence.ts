import type { Product, ProductVariant } from "@/types/catalog";

export type MatchEvidenceSource = "structured" | "title_only" | "none";
export type MatchStatus = "matched" | "ambiguous" | "insufficient_evidence" | "conflict" | "not_matched";

export type ProductMatchResult =
  | Readonly<{ status: "matched"; evidenceSource: Exclude<MatchEvidenceSource, "none">; productId: string }>
  | Readonly<{ status: Exclude<MatchStatus, "matched">; evidenceSource: MatchEvidenceSource; productId: null }>;

export type VariantMatchResult =
  | Readonly<{ status: "matched"; evidenceSource: "structured"; variantId: string }>
  | Readonly<{ status: Exclude<MatchStatus, "matched">; evidenceSource: MatchEvidenceSource; variantId: null }>;

export type VariantEvidenceAttributes = Partial<Pick<ProductVariant, "storage" | "color" | "region" | "condition">>;

export type VariantEvidence = Readonly<{
  source: MatchEvidenceSource;
  attributes: VariantEvidenceAttributes;
}>;

function normalized(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/[\s_-]+/g, "");
}

function suppliedAttributes(attributes: VariantEvidenceAttributes) {
  return Object.entries(attributes).filter((entry): entry is [keyof VariantEvidenceAttributes, string] =>
    typeof entry[1] === "string" && entry[1].trim().length > 0);
}

/**
 * Text may reject or diagnose a candidate, but only structured provider
 * evidence may positively establish a comparable Catalog Variant.
 */
export function matchVariantEvidence(
  variants: readonly ProductVariant[],
  evidence: VariantEvidence,
): VariantMatchResult {
  const attributes = suppliedAttributes(evidence.attributes);
  if (evidence.source === "none" || attributes.length === 0) {
    return { status: "insufficient_evidence", evidenceSource: evidence.source, variantId: null };
  }

  const matches = variants.filter((variant) => attributes.every(([key, value]) =>
    normalized(variant[key]) === normalized(value)));
  if (matches.length === 0) {
    return { status: "conflict", evidenceSource: evidence.source, variantId: null };
  }
  if (matches.length > 1) {
    return { status: "ambiguous", evidenceSource: evidence.source, variantId: null };
  }
  if (evidence.source !== "structured") {
    return { status: "insufficient_evidence", evidenceSource: evidence.source, variantId: null };
  }
  return { status: "matched", evidenceSource: "structured", variantId: matches[0].id };
}

export function isComparableVariantMatch(
  result: VariantMatchResult,
): result is Extract<VariantMatchResult, { status: "matched" }> {
  return result.status === "matched" && result.evidenceSource === "structured" && Boolean(result.variantId);
}

export function canParticipateInComparablePrice(
  candidate: Readonly<{ variantId: string | null; variantMatch: VariantMatchResult }>,
  expectedVariantId?: string | null,
): boolean {
  if (!isComparableVariantMatch(candidate.variantMatch) || candidate.variantId !== candidate.variantMatch.variantId) return false;
  return expectedVariantId === undefined || (expectedVariantId !== null && candidate.variantId === expectedVariantId);
}

/**
 * Provider-normalized SKU facts, not title extraction. The model is the full
 * canonical Catalog model name, including Pro/Max/Plus/Ultra where applicable.
 * Query tokens deliberately have no place in this identity contract.
 * No current PDD search adapter produces this evidence; fixtures do not grant
 * a provider SKU capability. Runtime provider parsers must establish each fact.
 */
export type PhoneSkuEvidence = {
  source: MatchEvidenceSource;
  identity?: { platform: string; externalProductId: string; externalSkuId: string };
  attributes: Partial<Record<"model" | "storage" | "color" | "region" | "condition", string>>;
  price?: {
    platform: string;
    externalProductId: string;
    externalSkuId: string;
    amount: number;
    currency: string;
    kind: "unconditional" | "conditional" | "product_reference";
  };
};

export type PhoneSkuEvidenceReason = "ready" | "structured_required" | "missing_sku_identity"
  | "incomplete_attributes" | "product_conflict" | "unconditional_sku_price_required"
  | "price_identity_mismatch" | "invalid_price" | "variant_conflict" | "variant_ambiguous";

export type PhoneSkuEvidenceResult =
  | { reason: "ready"; variantMatch: Extract<VariantMatchResult, { status: "matched" }>; comparablePrice: number }
  | { reason: Exclude<PhoneSkuEvidenceReason, "ready">; variantMatch: Exclude<VariantMatchResult, { status: "matched" }>; comparablePrice: null };

/**
 * Additional admission contract for future live SKU prices. Attribute-only
 * matchVariantEvidence remains the shared matcher (also used by Mock Sync),
 * but does not itself establish provider SKU identity or a SKU-bound price.
 * Do not feed a provider price to comparable selection before this admission.
 */
export function matchPhoneSkuEvidence(product: Product, evidence: PhoneSkuEvidence): PhoneSkuEvidenceResult {
  const reject = (reason: Exclude<PhoneSkuEvidenceReason, "ready">, status: "insufficient_evidence" | "conflict" | "ambiguous" = "insufficient_evidence"): PhoneSkuEvidenceResult => ({
    reason, comparablePrice: null,
    variantMatch: { status, evidenceSource: evidence.source, variantId: null },
  });
  if (evidence.source !== "structured") return reject("structured_required");
  const identity = evidence.identity;
  const nonEmpty = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
  if (!identity || ![identity.platform, identity.externalProductId, identity.externalSkuId].every(nonEmpty)) {
    return reject("missing_sku_identity");
  }
  const { model, storage, color, region, condition } = evidence.attributes;
  if (![model, storage, color, region, condition].every(nonEmpty)) return reject("incomplete_attributes");
  // Exact canonical model identity prevents a partial Catalog from making an
  // absent/other model or version suffix look uniquely matched.
  if (product.category !== "phone" || normalized(model!) !== normalized(product.name)) return reject("product_conflict", "conflict");
  const price = evidence.price;
  if (!price || price.kind !== "unconditional") return reject("unconditional_sku_price_required");
  if (!(["platform", "externalProductId", "externalSkuId"] as const).every((key) =>
    nonEmpty(price[key]) && price[key].trim() === identity[key].trim())) return reject("price_identity_mismatch", "conflict");
  if (!Number.isFinite(price.amount) || price.amount <= 0 || price.currency !== "CNY") return reject("invalid_price");
  const variantMatch = matchVariantEvidence(product.variants.filter((variant) => variant.productId === product.id), {
    source: "structured", attributes: { storage, color, region, condition: condition as ProductVariant["condition"] },
  });
  if (variantMatch.status !== "matched") return reject(variantMatch.status === "ambiguous" ? "variant_ambiguous" : "variant_conflict", variantMatch.status === "ambiguous" ? "ambiguous" : "conflict");
  return { reason: "ready", variantMatch, comparablePrice: price.amount };
}
