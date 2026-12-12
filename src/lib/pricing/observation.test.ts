import { describe, expect, it } from "vitest";
import { phones } from "@/data/phones";
import { canUseOfferFact, canUseOfferForScore } from "@/lib/catalog/provenance";
import { observeCatalogOffer, evaluatePriceObservation, calculateUnitPrice, type PriceObservation } from "./observation";
const product = phones[0]; const offer = product.variants[0].offers[0];
const context = { product, selectedVariantId: offer.variantId, objectKey: "retail_item", now: "2026-12-11T12:00:00Z" };
function price(): PriceObservation { return observeCatalogOffer(product, offer); }
describe("price observation and separate usage admission", () => {
  it("does not turn a Catalog record update time into a platform fetch time", () => {
    expect(price()).toMatchObject({ observedAt: null, recordedAt: offer.updatedAt });
  });
  it.each(["mock", "seed", "catalog", "platform_sync", "verified_platform", "unknown"])("preserves existing %s Catalog price policy", (source) => {
    const o = { ...offer, source }; const p = observeCatalogOffer(product, o); const result = evaluatePriceObservation(p, context);
    expect(result.uses.catalogSort.allowed).toBe(canUseOfferFact(o, "price", "sort"));
    expect(result.uses.catalogFilter.allowed).toBe(canUseOfferFact(o, "price", "filter"));
    expect(result.uses.compare.allowed).toBe(canUseOfferFact(o, "price", "compare"));
    expect(result.uses.score.allowed).toBe(canUseOfferForScore(o));
    expect(result.uses.aiPriceFact.allowed).toBe(canUseOfferFact(o, "price", "ai"));
    expect(result.realtime).toBe(false);
  });
  it("keeps product references and conditional prices out of all formal uses", () => {
    for (const kind of ["product_reference", "conditional"] as const) {
      const result = evaluatePriceObservation({ ...price(), origin: "live_reference", catalogOffer: undefined, kind, variantId: null, conditions: kind === "conditional" ? ["拼团"] : [] }, context);
      expect(result.uses.referenceDisplay.allowed).toBe(true);
      expect(Object.entries(result.uses).filter(([key]) => key !== "referenceDisplay").every(([,value]) => !value.allowed)).toBe(true);
    }
  });
  it("does not subtract a coupon or change the supplied price", () => {
    const p = { ...price(), kind: "conditional" as const, conditions: ["领券满额"] }; const before = structuredClone(p);
    evaluatePriceObservation(p, context); expect(p).toEqual(before);
    expect(calculateUnitPrice(p, { quantity: "1", unit: "count" })).toBeNull();
  });
  it.each([null, "0", "-1", "NaN", "1e3", "1.001"])("refuses missing/inexact CNY amount %s", (amount) => {
    expect(evaluatePriceObservation({ ...price(), amount }, context).uses.catalogSort.reason).toBe("invalid_amount");
  });
  it.each([null, "USD", "unknown"])("does not guess or convert currency %s", (currency) => {
    expect(evaluatePriceObservation({ ...price(), currency }, context).uses.compare.reason).toBe("unsupported_currency");
  });
  it.each(["clothing", "food", "unknown", "all"])("does not enable %s via price data", (categoryId) => {
    const r = evaluatePriceObservation({ ...price(), categoryId }, context);
    expect(Object.values(r.uses).every((v) => !v.allowed)).toBe(true);
  });
  it("requires matching object, ownership and selected Variant", () => {
    expect(evaluatePriceObservation({ ...price(), basis: { objectKey: "different_pack", quantity: "1", unit: "count" } }, context).uses.compare.reason).toBe("basis_mismatch");
    expect(evaluatePriceObservation({ ...price(), productId: "foreign" }, context).uses.compare.reason).toBe("identity_conflict");
    expect(evaluatePriceObservation(price(), { ...context, selectedVariantId: null }).uses.sameVariantComparison.reason).toBe("variant_unselected");
  });
  it("refuses changed Catalog amount and missing/unknown source", () => {
    expect(evaluatePriceObservation({ ...price(), amount: "1" }, context).uses.compare.reason).toBe("identity_conflict");
    expect(evaluatePriceObservation({ ...price(), origin: "unknown", catalogOffer: undefined }, context).uses.compare.reason).toBe("source_not_admitted");
  });
  it("does not promote fresh live data or offline evidence into Score/AI/comparison", () => {
    for (const origin of ["live_reference", "offline_fixture"] as const) {
      const r = evaluatePriceObservation({ ...price(), origin, catalogOffer: undefined, kind: "product_reference", variantId: null, observedAt: "2026-12-11T11:59:00Z", validUntil: "2026-12-11T12:01:00Z" }, context);
      expect(r.uses.score.allowed).toBe(false); expect(r.uses.aiPriceFact.allowed).toBe(false); expect(r.uses.sameVariantComparison.allowed).toBe(false);
    }
  });
  it("marks explicit expiry and invalid time, while legacy unknown freshness stays recorded", () => {
    expect(evaluatePriceObservation({ ...price(), observedAt: "2026-12-11T11:00:00Z", validUntil: context.now }, context)).toMatchObject({ freshness: "expired", realtime: false, uses: { compare: { allowed: false, reason: "expired" } } });
    expect(evaluatePriceObservation({ ...price(), observedAt: "invalid", validUntil: context.now }, context).freshness).toBe("invalid");
    expect(evaluatePriceObservation({ ...price(), observedAt: null }, context)).toMatchObject({ freshness: "unknown", realtime: false, uses: { catalogSort: { allowed: true } } });
  });
  it("keeps missing rating/sales out of Score but permits a ready AI price fact", () => {
    const p = observeCatalogOffer(product, { ...offer, source: "verified_platform", rating: null, sales: null });
    expect(evaluatePriceObservation(p, context).uses.score.allowed).toBe(false);
    expect(evaluatePriceObservation(p, context).uses.aiPriceFact.allowed).toBe(true);
  });
  it("computes exact per-item, per-kg, per-100g and repeating rational prices", () => {
    expect(calculateUnitPrice({ ...price(), amount: "10.00", basis: { objectKey: "pack", quantity: "2", unit: "count" } }, { quantity: "1", unit: "count" })).toMatchObject({ numerator: "5", denominator: "1" });
    const p = { ...price(), amount: "10", basis: { objectKey: "pack", quantity: "250", unit: "g" as const } };
    expect(calculateUnitPrice(p, { quantity: "1", unit: "kg" })).toMatchObject({ numerator: "40", denominator: "1", qualification: "arithmetic_only" });
    expect(calculateUnitPrice(p, { quantity: "100", unit: "g" })).toMatchObject({ numerator: "4", denominator: "1" });
    expect(calculateUnitPrice({ ...price(), amount: "1", basis: { objectKey: "pack", quantity: "3", unit: "count" } }, { quantity: "1", unit: "count" })).toMatchObject({ numerator: "1", denominator: "3" });
    expect(calculateUnitPrice(p, { quantity: "1", unit: "count" })).toBeNull();
  });
  it("does not reinterpret a legacy per-item Catalog price as a different quantity", () => {
    expect(evaluatePriceObservation({ ...price(), basis: { objectKey: "retail_item", quantity: "2", unit: "count" } }, context).uses.compare.allowed).toBe(false);
  });
  it("rejects SKU-price mismatch without changing reference semantics", () => {
    const v = product.variants[0];
    const skuEvidence = { source: "structured" as const, identity: { platform: "fixture", externalProductId: "listing", externalSkuId: "sku" },
      attributes: { model: product.name, storage: v.storage, color: v.color, region: v.region, condition: v.condition },
      price: { platform: "fixture", externalProductId: "listing", externalSkuId: "different", amount: offer.price, currency: "CNY", kind: "unconditional" as const } };
    expect(evaluatePriceObservation({ ...price(), skuEvidence }, context).uses.sameVariantComparison.reason).toBe("sku_evidence_rejected");
    skuEvidence.price.externalSkuId = "sku";
    const live = evaluatePriceObservation({ ...price(), skuEvidence, origin: "live_reference", catalogOffer: undefined }, context);
    expect(live.skuAdmission).toBe("contract_passed");
    expect(live.uses.sameVariantComparison).toEqual({ allowed: false, reason: "source_not_admitted" });
  });
  it("rejects invalid evaluation clocks and incompatible/fractional quantity units", () => {
    expect(evaluatePriceObservation(price(), { ...context, now: "invalid" }).uses.compare.allowed).toBe(false);
    expect(calculateUnitPrice({ ...price(), basis: { objectKey: "item", quantity: "0.5", unit: "count" } }, { quantity: "1", unit: "count" })).toBeNull();
    expect(calculateUnitPrice({ ...price(), basis: { objectKey: "item", quantity: "1", unit: "oz" as "g" } }, { quantity: "1", unit: "g" })).toBeNull();
  });
});
