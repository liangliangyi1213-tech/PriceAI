import { afterEach, describe, expect, it, vi } from "vitest";
import * as observation from "@/lib/pricing/observation";
import { scoreVariant } from "@/lib/scoring/value-score";
import { phones } from "@/data/phones";
import { buildCompareProducts } from "./compare-products";
afterEach(() => vi.restoreAllMocks());
describe("Compare explicit Variant context", () => {
  it("keeps automatic selection stable when database row order changes", () => {
    const p = structuredClone(phones[0]); const expected = buildCompareProducts([p], [p.slug])[0].selectedVariantId;
    p.variants.reverse();
    expect(buildCompareProducts([p], [p.slug])[0].selectedVariantId).toBe(expected);
  });
  it("uses the first Catalog variant by default rather than chasing the lowest price", () => {
    const p = structuredClone(phones[0]); p.variants[1].offers.forEach((o) => { o.price = 1; });
    const row = buildCompareProducts([p], [p.slug])[0];
    expect(row.selectedVariantId).toBe(p.variants[0].id);
    expect(row.selectionSource).toBe("automatic"); expect(row.lowestPrice).not.toBe(1);
  });
  it("honors explicit selection and never borrows a different variant price", () => {
    const p = structuredClone(phones[0]), v = p.variants[1]; v.offers = [];
    const row = buildCompareProducts([p], [p.slug], { [p.slug]: v.id })[0];
    expect(row.selectedVariantId).toBe(v.id); expect(row.selectionSource).toBe("explicit");
    expect(row.lowestPrice).toBeNull(); expect(row.storage).toBe(v.storage);
  });
  it("does not silently repair a stale or foreign selection", () => {
    const p = phones[0]; const row = buildCompareProducts([p], [p.slug], { [p.slug]: phones[1].variants[0].id })[0];
    expect(row.selectedVariantId).toBeNull(); expect(row.lowestPrice).toBeNull();
    expect(row.selectionSource).toBe("invalid");
  });
  it("rejects malformed price and Offer ownership using the selected context", () => {
    const p = structuredClone(phones[0]); p.variants[0].offers.forEach((o) => { o.price = 1.001; });
    expect(buildCompareProducts([p], [p.slug])[0].lowestPrice).toBeNull();
    p.variants[0].offers.forEach((o) => { o.price = 1; o.variantId = "foreign"; });
    expect(buildCompareProducts([p], [p.slug])[0].lowestPrice).toBeNull();
  });
  it.each(["catalog", "platform_sync", "mock", "seed", "unknown", "live_platform"])("preserves %s source admission without making it live", (source) => {
    const p = structuredClone(phones[0]); p.variants[0].offers.forEach((o) => { o.source = source; o.url = ""; });
    const row = buildCompareProducts([p], [p.slug])[0];
    expect(row.lowestPrice === null).toBe(["unknown", "live_platform"].includes(source));
    if (row.lowestPrice !== null) expect(row.valueScore).toBe(scoreVariant(p.variants[0]).total);
  });
  it.each(["conditional", "product_reference"] as const)("honors explicitly projected %s refusal", (kind) => {
    const original = observation.observeCatalogOffer;
    vi.spyOn(observation, "observeCatalogOffer").mockImplementation((p, o) => ({ ...original(p, o), kind }));
    expect(buildCompareProducts([phones[0]], [phones[0].slug])[0].lowestPrice).toBeNull();
  });
  it("rejects unsupported categories without reading any live reference data", () => {
    const p = { ...phones[0], category: "clothing" } as unknown as typeof phones[0];
    expect(buildCompareProducts([p], [p.slug])).toEqual([]);
  });
});
