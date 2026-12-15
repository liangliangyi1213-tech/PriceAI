import { afterEach, describe, expect, it, vi } from "vitest";
import { phones } from "@/data/phones";
import { scoreVariant } from "./value-score";
import { scoreCatalogVariant } from "./catalog-score";
import * as observation from "@/lib/pricing/observation";
import { searchPhoneCatalog } from "@/lib/search/products";
import { buildCompareProducts } from "@/lib/compare/compare-products";
import { buildProductFacts, fallbackInsight, getProductInsight } from "@/lib/ai/product-insight";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProductInsightPanel } from "@/components/product/product-insight-panel";
import { hashProductFacts } from "@/lib/ai/facts-hash";
import { searchCategoryRegistry } from "@/lib/search/category-context";
afterEach(() => vi.restoreAllMocks());
describe("formal Catalog Score entry", () => {
  it.each(phones.map((p) => [p.slug, p] as const))("preserves all valid phone gold scores %s", (_, p) => {
    for (const v of p.variants) expect(scoreCatalogVariant(p, v.id).total).toBe(scoreVariant(v).total);
  });
  it("rejects unknown category and foreign Variant without fallback", () => {
    const p = phones[0];
    expect(scoreCatalogVariant({ ...p, category: "unknown" } as unknown as typeof p, p.variants[0].id).total).toBeNull();
    expect(scoreCatalogVariant(p, "foreign").total).toBeNull();
    expect(scoreCatalogVariant(p, undefined).total).toBeNull();
  });
  it("uses score permission rather than compare and gates formal search and Compare", () => {
    const original = observation.evaluatePriceObservation;
    vi.spyOn(observation, "evaluatePriceObservation").mockImplementation((p, c) => {
      const r = original(p, c); return { ...r, uses: { ...r.uses, score: { allowed: false, reason: "fact_not_ready" } } };
    });
    const p = phones[0];
    expect(scoreCatalogVariant(p, p.variants[0].id).total).toBeNull();
    expect(searchPhoneCatalog([p], { sort: "relevance" })[0].valueScore).toBeNull();
    expect(buildCompareProducts([p], [p.slug])[0].valueScore).toBeNull();
    expect(buildCompareProducts([p], [p.slug])[0].lowestPrice).not.toBeNull();
  });
  it("does not score malformed price or borrow another Variant", () => {
    const p = structuredClone(phones[0]); p.variants[0].offers.forEach((o) => { o.price = 1.001; });
    expect(scoreCatalogVariant(p, p.variants[0].id).total).toBeNull();
    expect(scoreCatalogVariant(p, p.variants[1].id).total).not.toBeNull();
  });
  it("does not mutate original AI facts or cache bytes", () => {
    const p = phones[0], v = p.variants[0]; const facts = buildProductFacts(p, v), hash = hashProductFacts(facts);
    scoreCatalogVariant(p, v.id);
    expect(buildProductFacts(p, v)).toEqual(facts); expect(hashProductFacts(facts)).toBe(hash);
  });
  it.each(["clothing", "food", "beauty"])("refuses planned %s", (category) => {
    const p = { ...phones[0], category } as unknown as typeof phones[0];
    expect(scoreCatalogVariant(p, p.variants[0].id)).toMatchObject({ status: "not_applicable", total: null });
  });
  it("refuses a missing scoring strategy", () => {
    const previous = searchCategoryRegistry.phones.capabilities;
    try {
      searchCategoryRegistry.phones.capabilities = { ...previous, scorePolicy: null };
      expect(scoreCatalogVariant(phones[0], phones[0].variants[0].id).total).toBeNull();
    } finally { searchCategoryRegistry.phones.capabilities = previous; }
  });
  it.each(["conditional", "product_reference", "incomplete_sku"])("rejects projected %s for the formal Score entry", (scenario) => {
    const original = observation.observeCatalogOffer;
    vi.spyOn(observation, "observeCatalogOffer").mockImplementation((p, o) => ({ ...original(p, o),
      ...(scenario === "incomplete_sku" ? { skuEvidence: { source: "title_only" as const, attributes: { model: p.name } } }
        : { kind: scenario as "conditional" | "product_reference" }),
    }));
    expect(scoreCatalogVariant(phones[0], phones[0].variants[0].id).total).toBeNull();
  });
  it.each(["rating", "sales"] as const)("does not fill missing %s", (key) => {
    const p = structuredClone(phones[0]); p.variants[0].offers.forEach((o) => { o[key] = null; });
    expect(scoreCatalogVariant(p, p.variants[0].id).total).toBeNull();
  });
  it("refuses misbound offers and keeps after-sales as algorithm metadata", () => {
    const p = structuredClone(phones[0]);
    const result = scoreCatalogVariant(p, p.variants[0].id);
    expect(result.score?.readiness.algorithmBasis.afterSales).toMatchObject({ value: 90, isPlatformFact: false });
    p.variants[0].offers.forEach((o) => { o.variantId = "foreign"; });
    expect(scoreCatalogVariant(p, p.variants[0].id).total).toBeNull();
  });
  it("rejects conflicting legacy cache recommendations before the AI panel path", async () => {
    const p = structuredClone(phones[0]), v = p.variants[0];
    v.offers.forEach((o) => { o.price = 1.001; o.source = "verified_platform"; });
    expect(scoreCatalogVariant(p, v.id).total).toBeNull();
    const legacyFacts = buildProductFacts(p, v);
    expect(legacyFacts.valueScore).toBeNull();
    expect(legacyFacts.lowestPrice).toBeNull();
    const cached = { ...fallbackInsight(legacyFacts), verdict: "95/100 综合性价比较高" };
    const generate = vi.fn();
    const cache = { get: vi.fn().mockResolvedValue(cached), upsert: vi.fn() };
    const insight = await getProductInsight(p, v, { cache, generate });
    expect(generate).not.toHaveBeenCalled(); expect(cache.upsert).not.toHaveBeenCalled(); expect(cache.get).not.toHaveBeenCalled();
    const html = renderToStaticMarkup(createElement(ProductInsightPanel, { insight, usesDemonstrationData: false }));
    expect(html).not.toContain("95/100"); expect(html).not.toContain("综合性价比较高");
  });
});
