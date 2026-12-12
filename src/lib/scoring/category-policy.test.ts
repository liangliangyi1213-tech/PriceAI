import { describe, expect, it } from "vitest";
import { phones } from "@/data/phones";
import { scoreVariant } from "./value-score";
import { observeCatalogOffer } from "@/lib/pricing/observation";
import { searchCategoryRegistry } from "@/lib/search/category-context";
import { scoreCategoryVariant } from "./category-policy";

const now = "2026-12-12T10:00:00Z";
function input(product = structuredClone(phones[0])) {
  return { categoryId: "phones", product, variantId: product.variants[0].id, now };
}
describe("category scoring applicability, opt-in only", () => {
  it.each(phones.map((p) => [p.id, p] as const))("preserves every legacy phone gold result: %s", (_, product) => {
    for (const variant of product.variants) {
      const before = structuredClone(product);
      const r = scoreCategoryVariant({ ...input(product), variantId: variant.id });
      expect(r).toMatchObject({ status: "supported", total: scoreVariant(variant).total, score: scoreVariant(variant) });
      expect(product).toEqual(before);
    }
  });
  it.each(["clothing", "food", "beauty", "appliances", "household"])("does not apply phone scores to planned %s", (categoryId) => {
    expect(scoreCategoryVariant({ ...input(), categoryId })).toMatchObject({ status: "not_applicable", total: null, reason: "category_planned" });
  });
  it.each(["unknown", "all", undefined])("does not fall back for %s", (categoryId) => {
    expect(scoreCategoryVariant({ ...input(), categoryId })).toMatchObject({ status: "unsupported", total: null });
  });
  it("refuses a missing implemented scoring capability", () => {
    const old = searchCategoryRegistry.phones.capabilities;
    try {
      searchCategoryRegistry.phones.capabilities = { ...old, scorePolicy: null };
      expect(scoreCategoryVariant(input()).reason).toBe("strategy_unavailable");
    } finally { searchCategoryRegistry.phones.capabilities = old; }
  });
  it.each(["rating", "sales"] as const)("does not replace missing %s with zero", (key) => {
    const i = input(); i.product.variants[0].offers.forEach((o) => { o[key] = null; });
    expect(scoreCategoryVariant(i)).toMatchObject({ status: "insufficient_data", total: null, reason: "facts_insufficient" });
  });
  it.each([NaN, Infinity, -1, 101])("rejects invalid performance %s", (performance) => {
    const i = input(); i.product.variants[0].performance = performance;
    expect(scoreCategoryVariant(i).total).toBeNull();
  });
  it.each(["catalog", "platform_sync", "unknown", "live_platform"])("does not score numeric %s records", (source) => {
    const i = input(); i.product.variants[0].offers.forEach((o) => { o.source = source; o.url = ""; });
    expect(scoreCategoryVariant(i).total).toBeNull();
  });
  it("keeps after-sales as the existing algorithm baseline even when service facts are missing", () => {
    const i = input(); i.product.variants[0].offers.forEach((o) => { o.warranty = null; o.shipping = null; });
    expect(scoreCategoryVariant(i).score?.readiness.algorithmBasis.afterSales).toEqual({ value: 90, kind: "priceai_uniform_algorithm_baseline", isPlatformFact: false });
    expect(scoreCategoryVariant(i).total).toBe(scoreVariant(i.product.variants[0]).total);
  });
  it.each(["conditional", "product_reference"] as const)("honors K2-B %s refusal before scoring", (kind) => {
    const i = input(); const prices = i.product.variants[0].offers.map((o) => ({ ...observeCatalogOffer(i.product, o), kind }));
    expect(scoreCategoryVariant({ ...i, prices }).total).toBeNull();
  });
  it("rejects cross-Product variants", () => {
    expect(scoreCategoryVariant({ ...input(), variantId: "foreign" }).reason).toBe("identity_conflict");
  });
});
