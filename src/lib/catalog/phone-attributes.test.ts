import { describe, expect, it } from "vitest";
import { phones } from "@/data/phones";
import { mapCatalog } from "./mapper";
import { projectLegacyPhoneProduct } from "./phone-attributes";
import { matchPhoneSkuEvidence } from "@/lib/matching/evidence";
import { scoreVariant } from "@/lib/scoring/value-score";

describe("legacy phone compatibility projection", () => {
  it("projects every current phone without changing source data, identities, provenance or scores", () => {
    for (const product of phones) {
      const before = structuredClone(product);
      const scores = product.variants.map(scoreVariant);
      const result = projectLegacyPhoneProduct(product);
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error("phone projection failed");
      expect(result.product).toMatchObject({ id: product.id, slug: product.slug, brand: product.brand, name: product.name, categoryId: "phones", attributeSchemaVersion: 1 });
      expect(result.product.attributes["phone.model"]).toEqual({ state: "known", kind: "string", value: product.name });
      product.variants.forEach((variant, index) => {
        const projected = result.product.variants[index];
        expect(projected).toMatchObject({ id: variant.id, productId: product.id, algorithmInputs: { policy: "phone_v1", performance: variant.performance } });
        expect(projected.offers).toEqual(variant.offers);
        expect(projected.attributes).toEqual({
          "phone.storage": { state: "known", kind: "quantity", amount: variant.storage.replace("GB", ""), unit: "GB" },
          "phone.color": { state: "known", kind: "string", value: variant.color },
          "phone.region": { state: "known", kind: "string", value: variant.region },
          "phone.condition": { state: "known", kind: "enum", value: variant.condition },
        });
      });
      expect(product).toEqual(before);
      expect(product.variants.map(scoreVariant)).toEqual(scores);
      expect(matchPhoneSkuEvidence(product, { source: "title_only", attributes: { model: product.name } }).reason).toBe("structured_required");
    }
  });
  it("projects persisted nullable Offer facts without inventing defaults", () => {
    const [product] = mapCatalog(
      [{ id: "p", slug: "p", brand: "品牌", name: "完整型号 Pro", category: "phone", description: "", image: "", specs: {} }],
      [{ id: "v", product_id: "p", storage: "1TB", color: "黑色", region: "港版", condition: "官翻", performance: 80 }],
      [{ id: "o", variant_id: "v", platform: "淘宝", seller: "", title: "完整型号 Pro", price: 100, original_price: null, rating: null, sales: null, shipping: null, warranty: null, url: "#", updated_at: "2026-12-01T00:00:00Z", match_confidence: 1, source: "unknown" }],
    );
    const result = projectLegacyPhoneProduct(product);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("projection failed");
    expect(result.product.variants[0].offers[0]).toMatchObject({ id: "o", variantId: "v", source: "unknown", rating: null, sales: null, shipping: null, warranty: null });
    expect(result.product.variants[0].attributes["phone.storage"]).toEqual({ state: "known", kind: "quantity", amount: "1", unit: "TB" });
    expect(result.product.variants[0].attributes["phone.condition"]).toEqual({ state: "known", kind: "enum", value: "官翻" });
  });
  it.each(["", "未知", "256GB 黑色", "0GB"])("rejects incomplete or inferred capacity %s", (storage) => {
    const product = structuredClone(phones[0]);
    product.variants[0].storage = storage;
    expect(projectLegacyPhoneProduct(product)).toMatchObject({ ok: false });
  });
  it("rejects foreign Product/Variant and Offer ownership", () => {
    const product = structuredClone(phones[0]);
    product.variants[0].productId = "other";
    expect(projectLegacyPhoneProduct(product)).toEqual({ ok: false, reason: "identity_mismatch" });
    product.variants[0].productId = product.id;
    product.variants[0].offers[0].variantId = "other";
    expect(projectLegacyPhoneProduct(product)).toEqual({ ok: false, reason: "identity_mismatch" });
  });
  it.each(["color", "region", "condition"] as const)("does not fill missing %s with a fabricated fact", (key) => {
    const product = structuredClone(phones[0]);
    Object.assign(product.variants[0], { [key]: "" });
    expect(projectLegacyPhoneProduct(product)).toMatchObject({ ok: false, reason: "invalid_attributes" });
  });
  it("keeps invalid performance unknown in the algorithm namespace", () => {
    const product = structuredClone(phones[0]);
    product.variants[0].performance = NaN;
    const result = projectLegacyPhoneProduct(product);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("projection failed");
    expect(result.product.variants[0].algorithmInputs).toEqual({ policy: "phone_v1", performance: null });
    expect(result.product.variants[0].attributes).not.toHaveProperty("performance");
    expect(scoreVariant(product.variants[0]).total).toBeNull();
  });
  it("rejects duplicated variant/offer identities", () => {
    const product = structuredClone(phones[0]);
    product.variants.push(structuredClone(product.variants[0]));
    expect(projectLegacyPhoneProduct(product)).toEqual({ ok: false, reason: "identity_mismatch" });
    product.variants.pop();
    product.variants[0].offers.push(structuredClone(product.variants[0].offers[0]));
    expect(projectLegacyPhoneProduct(product)).toEqual({ ok: false, reason: "identity_mismatch" });
  });
});
