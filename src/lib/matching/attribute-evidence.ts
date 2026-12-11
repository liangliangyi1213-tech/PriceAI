import type { AttributeBag, AttributeSchema, AttributeCatalogProduct, CatalogCategoryId } from "@/types/catalog-attributes";
import type { MatchEvidenceSource, MatchStatus } from "./evidence";
import { validateAttributeSet, compareAttributeValues } from "@/lib/catalog/attributes";

export type OfflineAttributeEvidence = {
  origin: "synthetic_fixture" | "untrusted";
  source: MatchEvidenceSource;
  categoryId: CatalogCategoryId;
  schemaVersion: number;
  productId: string;
  brand: string;
  productAttributes: AttributeBag;
  variantAttributes: AttributeBag;
  identity?: { platform: string; externalProductId: string; externalSkuId: string; targetProductId: string };
  price?: { platform: string; externalProductId: string; externalSkuId: string; amount: number; currency: string; kind: "unconditional" | "conditional" | "product_reference" };
};
export type AttributeEvidenceReason = "untrusted_evidence" | "unsupported_version" | "category_conflict" | "identity_conflict"
  | "structured_required" | "invalid_contract" | "attribute_conflict" | "incomplete_attributes" | "variant_ambiguous" | "attributes_sufficient";
export type SkuBindingReason = "attributes_required" | "missing_sku_identity" | "sku_product_conflict"
  | "unconditional_sku_price_required" | "price_identity_mismatch" | "invalid_price" | "binding_sufficient";
export type OfflineEvidenceAssessment = Readonly<{
  purpose: "offline_contract";
  attributeEvidence: { status: MatchStatus; reason: AttributeEvidenceReason };
  skuBinding: { status: "not_evaluated" | "sufficient" | "insufficient_evidence" | "conflict"; reason: SkuBindingReason };
  confirmedVariantId: null;
  unconditionalSkuPrice: null;
}>;
/**
 * Definition-driven OFFLINE assessment, not another category dispatcher.
 * The origin label is a fixture declaration, never production authentication.
 * Even sufficient synthetic binding exposes no official identity or price.
 */
export function evaluateAttributeEvidence(schema: AttributeSchema, target: AttributeCatalogProduct, evidence: OfflineAttributeEvidence): OfflineEvidenceAssessment {
  const base = { purpose: "offline_contract" as const, confirmedVariantId: null, unconditionalSkuPrice: null };
  const reject = (status: MatchStatus, reason: AttributeEvidenceReason): OfflineEvidenceAssessment => ({ ...base, attributeEvidence: { status, reason }, skuBinding: { status: "not_evaluated", reason: "attributes_required" } });
  if (evidence.origin !== "synthetic_fixture") return reject("insufficient_evidence", "untrusted_evidence");
  if (schema.version !== evidence.schemaVersion || schema.version !== target.attributeSchemaVersion) return reject("insufficient_evidence", "unsupported_version");
  if (schema.categoryId !== target.categoryId || schema.categoryId !== evidence.categoryId) return reject("conflict", "category_conflict");
  if (!target.id.trim() || !target.brand.trim() || evidence.productId !== target.id || evidence.brand !== target.brand) return reject("conflict", "identity_conflict");
  if (evidence.source !== "structured") return reject("insufficient_evidence", "structured_required");
  // This phase authorizes no implicit size/unit equivalence for identity.
  if (["product", "variant"].some((scope) => !schema.definitions.some((d) => d.scope === scope && d.required && d.comparison === "exact"))
    || schema.definitions.some((d) => d.comparison === "equivalent_quantity" || (d.required && d.comparison !== "exact"))) return reject("insufficient_evidence", "invalid_contract");
  const sets = [target.attributes, evidence.productAttributes, evidence.variantAttributes, ...target.variants.map((v) => v.attributes)];
  if (sets.some((set) => Object.values(set).some((v) => v.state === "conflict"))) return reject("conflict", "attribute_conflict");
  if (!validateAttributeSet(schema, "product", target.attributes).valid
    || !validateAttributeSet(schema, "product", evidence.productAttributes).valid
    || !validateAttributeSet(schema, "variant", evidence.variantAttributes).valid
    || target.variants.some((v) => !validateAttributeSet(schema, "variant", v.attributes).valid)) return reject("insufficient_evidence", "incomplete_attributes");
  const equal = (scope: "product" | "variant", expected: AttributeBag, supplied: AttributeBag) => schema.definitions
    .filter((d) => d.scope === scope && d.comparison !== "display_only" && (d.required || supplied[d.id]?.state === "known"))
    .every((d) => compareAttributeValues(d, expected[d.id], supplied[d.id]) === "equal");
  if (!equal("product", target.attributes, evidence.productAttributes)) return reject("conflict", "attribute_conflict");
  if (target.variants.some((v) => !v.id.trim() || v.productId !== target.id)
    || new Set(target.variants.map((v) => v.id)).size !== target.variants.length) return reject("conflict", "identity_conflict");
  const matches = target.variants.filter((v) => equal("variant", v.attributes, evidence.variantAttributes));
  if (matches.length === 0) return reject("conflict", "attribute_conflict");
  if (matches.length !== 1) return reject("ambiguous", "variant_ambiguous");
  const attributes = { status: "matched" as const, reason: "attributes_sufficient" as const };
  const binding = (status: OfflineEvidenceAssessment["skuBinding"]["status"], reason: SkuBindingReason): OfflineEvidenceAssessment => ({ ...base, attributeEvidence: attributes, skuBinding: { status, reason } });
  const nonempty = (v: string) => v.trim().length > 0;
  const identity = evidence.identity;
  if (!identity || ![identity.platform, identity.externalProductId, identity.externalSkuId].every(nonempty)) return binding("insufficient_evidence", "missing_sku_identity");
  if (identity.targetProductId !== target.id) return binding("conflict", "sku_product_conflict");
  const price = evidence.price;
  if (!price || price.kind !== "unconditional") return binding("insufficient_evidence", "unconditional_sku_price_required");
  if (!(["platform", "externalProductId", "externalSkuId"] as const).every((key) => price[key] === identity[key])) return binding("conflict", "price_identity_mismatch");
  if (!Number.isFinite(price.amount) || price.amount <= 0 || !/^[A-Z]{3}$/.test(price.currency)) return binding("insufficient_evidence", "invalid_price");
  return binding("sufficient", "binding_sufficient");
}
