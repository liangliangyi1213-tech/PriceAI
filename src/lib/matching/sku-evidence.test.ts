import { describe, expect, it } from "vitest";
import { phones } from "@/data/phones";
import { canParticipateInComparablePrice, matchPhoneSkuEvidence, type PhoneSkuEvidence } from "./evidence";

const product = phones.find((item) => item.slug === "apple-iphone-16-pro")!;
const variant = product.variants[0];
// Synthetic contract fixture. It does not represent PDD API capability.
function fixture(): PhoneSkuEvidence {
  return {
    source: "structured",
    identity: { platform: "pdd", externalProductId: "fixture-listing", externalSkuId: "fixture-sku" },
    attributes: { model: product.name, storage: variant.storage, color: variant.color, region: variant.region, condition: variant.condition },
    price: { platform: "pdd", externalProductId: "fixture-listing", externalSkuId: "fixture-sku", amount: 7000, currency: "CNY", kind: "unconditional" },
  };
}

describe("phone SKU evidence contract", () => {
  it("accepts complete uniquely matched evidence and the price bound to that exact SKU", () => {
    const result = matchPhoneSkuEvidence(product, fixture());
    expect(result.reason).toBe("ready");
    expect(result.comparablePrice).toBe(7000);
    expect(canParticipateInComparablePrice({ variantId: result.variantMatch.variantId, variantMatch: result.variantMatch }, variant.id)).toBe(true);
  });
  it.each(["model", "storage", "color", "region", "condition"] as const)("rejects missing %s even with a one-Variant Catalog", (key) => {
    const evidence = fixture();
    delete evidence.attributes[key];
    const result = matchPhoneSkuEvidence({ ...product, variants: [variant] }, evidence);
    expect(result.reason).toBe("incomplete_attributes");
    expect(result.variantMatch.variantId).toBeNull();
    expect(result.comparablePrice).toBeNull();
  });
  it.each(["title_only", "none"] as const)("rejects %s evidence", (source) => {
    expect(matchPhoneSkuEvidence(product, { ...fixture(), source }).reason).toBe("structured_required");
  });
  it("does not treat listing identity, a title or a query token as SKU evidence", () => {
    const evidence = fixture();
    evidence.identity!.externalSkuId = "";
    expect(matchPhoneSkuEvidence(product, evidence).reason).toBe("missing_sku_identity");
    expect(matchPhoneSkuEvidence(product, { source: "title_only", attributes: { model: product.name } }).comparablePrice).toBeNull();
  });
  it.each(["platform", "externalProductId", "externalSkuId"] as const)("rejects a price for another %s", (key) => {
    const evidence = fixture();
    evidence.price![key] = "other";
    expect(matchPhoneSkuEvidence(product, evidence).reason).toBe("price_identity_mismatch");
  });
  it.each(["conditional", "product_reference"] as const)("rejects %s prices", (kind) => {
    const evidence = fixture();
    evidence.price!.kind = kind;
    expect(matchPhoneSkuEvidence(product, evidence).reason).toBe("unconditional_sku_price_required");
  });
  it.each([0, -1, NaN, Infinity])("rejects invalid price %s", (amount) => {
    const evidence = fixture(); evidence.price!.amount = amount;
    expect(matchPhoneSkuEvidence(product, evidence).reason).toBe("invalid_price");
  });
  it("rejects missing price and foreign currency", () => {
    const evidence = fixture(); delete evidence.price;
    expect(matchPhoneSkuEvidence(product, evidence).reason).toBe("unconditional_sku_price_required");
    expect(matchPhoneSkuEvidence(product, { ...fixture(), price: { ...fixture().price!, currency: "USD" } }).reason).toBe("invalid_price");
  });
  it.each(["iPhone 16 Pro Max", "iPhone 16 Plus", "iPhone 16", "Xiaomi 15 Ultra"])("rejects model/suffix conflict %s", (model) => {
    const evidence = fixture(); evidence.attributes.model = model;
    expect(matchPhoneSkuEvidence(product, evidence).reason).toBe("product_conflict");
  });
  it.each(["storage", "color", "region", "condition"] as const)("rejects conflicting %s", (key) => {
    const evidence = fixture(); evidence.attributes[key] = "conflicting";
    expect(matchPhoneSkuEvidence(product, evidence).reason).toBe("variant_conflict");
  });
  it("rejects ambiguous Catalog Variants", () => {
    expect(matchPhoneSkuEvidence({ ...product, variants: [variant, { ...variant, id: "another" }] }, fixture()).reason).toBe("variant_ambiguous");
  });
  it("never borrows a Variant owned by another Product", () => {
    expect(matchPhoneSkuEvidence({ ...product, variants: [{ ...variant, productId: "other-product" }] }, fixture()).reason).toBe("variant_conflict");
  });
  it("rejects missing/blank listing, platform or SKU identity", () => {
    const evidence = fixture(); delete evidence.identity;
    expect(matchPhoneSkuEvidence(product, evidence).reason).toBe("missing_sku_identity");
    for (const key of ["platform", "externalProductId", "externalSkuId"] as const) {
      const missing = fixture(); missing.identity![key] = " ";
      expect(matchPhoneSkuEvidence(product, missing).reason).toBe("missing_sku_identity");
    }
  });
  it("rejects blank required attributes and a title containing several model choices", () => {
    const evidence = fixture(); evidence.attributes.color = " ";
    expect(matchPhoneSkuEvidence(product, evidence).reason).toBe("incomplete_attributes");
    evidence.attributes.color = variant.color;
    evidence.attributes.model = "iPhone 16 Pro / iPhone 16 Pro Max";
    expect(matchPhoneSkuEvidence(product, evidence).reason).toBe("product_conflict");
  });
});
