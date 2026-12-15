import { afterEach, describe, expect, it, vi } from "vitest";
import { phones } from "@/data/phones";
import type { Product } from "@/types/catalog";
import * as observation from "@/lib/pricing/observation";
import { classifyOfferProvenance } from "@/lib/catalog/provenance";
import { catalogOfferSourceLabel } from "@/lib/pricing/offer-provenance";
import { scoreVariant } from "@/lib/scoring/value-score";
import { buildProductFacts } from "@/lib/ai/product-insight";
import { hashProductFacts } from "@/lib/ai/facts-hash";
import type { ProductSearchQuery } from "./query";
import { productSearchSorts } from "./query";
import { searchCatalog, searchPhoneCatalog } from "./products";
import type { LivePinduoduoOffer } from "./pinduoduo-live-offer";
import type { LiveTaobaoProductOffer } from "./taobao-live-offer";

const evaluate = observation.evaluatePriceObservation;
const observe = observation.observeCatalogOffer;
const goldQueries: ProductSearchQuery[] = [
  ...productSearchSorts.map((sort) => ({ sort })),
  ...["iPhone 16 Pro", "Xiaomi 15", "小米 15", "REDMI K80", "不存在的型号"].map((query) => ({ query, sort: "relevance" as const })),
  ...["Apple", "小米", "REDMI"].map((brand) => ({ brands: [brand], sort: "relevance" as const })),
  { minPrice: 3000, maxPrice: 6000, sort: "price_asc" }, { minPrice: 6000, sort: "price_desc" },
  { maxPrice: 3000, sort: "price_asc" }, { minScore: 75, sort: "score_desc" },
];
function oneOfferProduct() {
  const product = structuredClone(phones[0]);
  product.variants = [{ ...product.variants[0], offers: [{ ...product.variants[0].offers[0], price: 1000 }] }];
  return product;
}
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });
describe("formal phone search Catalog price eligibility wiring", () => {
  it.each(["mock", "seed", "catalog", "platform_sync", "verified_platform", "unknown"])("matches the unchanged legacy gold results for %s across 18 query/sort/filter cases", (source) => {
    const products = structuredClone(phones);
    for (const p of products) for (const v of p.variants) for (const o of v.offers) { o.source = source; o.url = ""; }
    const before = structuredClone(products);
    for (const query of goldQueries) expect(searchPhoneCatalog(products, query)).toEqual(searchCatalog(products, query));
    expect(products).toEqual(before);
  });
  it("uses K2-B once per associated Offer without fabricating SKU or fetch evidence", () => {
    const spy = vi.spyOn(observation, "evaluatePriceObservation");
    const row = searchPhoneCatalog([phones[0]], { sort: "price_asc" })[0];
    const scoredVariant = phones[0].variants.find((v) => v.id === row.selectedVariantId)!;
    // Catalog selection evaluates all offers once; the independent Score
    // entry reassesses only the selected Variant for score-specific usage.
    expect(spy).toHaveBeenCalledTimes(phones[0].variants.flatMap((v) => v.offers).length + scoredVariant.offers.length);
    for (const [p, c] of spy.mock.calls) {
      expect(p).toMatchObject({ origin: "catalog_record", currency: "CNY", observedAt: null, validUntil: null });
      expect(p.skuEvidence).toBeUndefined(); expect(c.product.id).toBe(p.productId);
      expect(c.selectedVariantId).toBe(p.variantId);
      expect(Number.isFinite(Date.parse(c.now))).toBe(true);
    }
  });
  it("respects catalogSort independently of catalogFilter and leaves the shared legacy/home entry unchanged", () => {
    const p = oneOfferProduct();
    vi.spyOn(observation, "evaluatePriceObservation").mockImplementation((price, context) => {
      const r = evaluate(price, context);
      return { ...r, uses: { ...r.uses, catalogSort: { allowed: false, reason: "fact_not_ready" } } };
    });
    const row = searchPhoneCatalog([p], { minPrice: 1000, maxPrice: 1000, sort: "price_asc" })[0];
    expect(row).toBeDefined(); expect(row.lowestOffer).toBeUndefined(); expect(row.displayLowestPrice).toBeNull();
    expect(searchCatalog([p], { sort: "price_asc" })[0].lowestOffer?.price).toBe(1000);
  });
  it("does not use a sort permission as filter permission", () => {
    const p = oneOfferProduct();
    vi.spyOn(observation, "evaluatePriceObservation").mockImplementation((price, context) => {
      const r = evaluate(price, context);
      return { ...r, uses: { ...r.uses, catalogFilter: { allowed: false, reason: "fact_not_ready" } } };
    });
    expect(searchPhoneCatalog([p], { sort: "price_asc" })[0].displayLowestPrice).toBe(1000);
    expect(searchPhoneCatalog([p], { maxPrice: 2000, sort: "price_asc" })).toEqual([]);
  });
  it.each([1.001, Number.NaN, 0, -1])("rejects invalid Catalog amount %s without changing the legacy entry", (price) => {
    const p = oneOfferProduct(); p.variants[0].offers[0].price = price;
    const row = searchPhoneCatalog([p], { sort: "relevance" })[0];
    expect(row.lowestOffer).toBeUndefined(); expect(row.displayLowestPrice).toBeNull();
    expect(searchPhoneCatalog([p], { minPrice: 0, sort: "price_asc" })).toEqual([]);
  });
  it.each(["offer_variant", "variant_product"])("rejects %s identity conflicts instead of selecting another Product's price", (kind) => {
    const p = oneOfferProduct();
    if (kind === "offer_variant") p.variants[0].offers[0].variantId = "foreign";
    else p.variants[0].productId = "foreign";
    expect(searchPhoneCatalog([p], { sort: "relevance" })[0].displayLowestPrice).toBeNull();
  });
  it.each(["conditional", "product_reference"] as const)("honors K2-B refusal when a projection explicitly declares %s", (kind) => {
    // The current Offer DTO has no condition field. This tests the integration
    // against an explicit future projection, not invented current Catalog data.
    vi.spyOn(observation, "observeCatalogOffer").mockImplementation((p, o) => ({ ...observe(p, o), kind }));
    const p = oneOfferProduct();
    expect(searchPhoneCatalog([p], { sort: "relevance" })[0].displayLowestPrice).toBeNull();
    expect(searchPhoneCatalog([p], { maxPrice: 2000, sort: "price_asc" })).toEqual([]);
  });
  it("does not enable planned/unknown Product categories", () => {
    for (const category of ["clothing", "unknown"]) {
      const p = { ...oneOfferProduct(), category } as Product;
      expect(searchPhoneCatalog([p], { sort: "relevance" })[0].displayLowestPrice).toBeNull();
    }
  });
  it("keeps incomplete PDD and Taobao references displayed separately and out of price metrics", () => {
    const p = oneOfferProduct();
    const pdd: LivePinduoduoOffer = { productId: p.id, variantId: null, goodsId: "own-reference",
      productMatch: { status: "matched", evidenceSource: "title_only", productId: p.id },
      variantMatch: { status: "insufficient_evidence", evidenceSource: "title_only", variantId: null },
      title: "自有离线参考", image: null, merchant: "", merchantType: null, hasCoupon: false, providerIndicators: [], price: 1, source: "live", fetchedAt: "2026-12-12T00:00:00Z", relevance: 1 };
    const tb: LiveTaobaoProductOffer = { productId: p.id, variantId: null, itemId: "own-reference", title: "自有离线参考", image: null,
      merchant: "", salePrice: 2, promotionPrice: 0.5, promotionTags: ["条件"], providerIndicators: [], productUrl: null, source: "live" };
    const pm = new Map([[p.id, [pdd]]]), tm = new Map([[p.id, [tb]]]);
    const baseline = searchPhoneCatalog([p], { sort: "price_asc" })[0];
    const row = searchPhoneCatalog([p], { sort: "price_asc" }, pm, tm)[0];
    expect(row).toEqual({ ...baseline, livePinduoduoOffers: [pdd], liveTaobaoOffers: [tb] });
    expect(searchPhoneCatalog([p], { maxPrice: 10, sort: "price_asc" }, pm, tm)).toEqual([]);
  });
  it("preserves demo/recorded labels, original SKU IDs, Score and AI/cache facts", () => {
    const p = structuredClone(phones[0]); const before = structuredClone(p);
    const facts = buildProductFacts(p, p.variants[0]), hash = hashProductFacts(facts);
    const legacy = searchCatalog([p], { sort: "relevance" })[0];
    const row = searchPhoneCatalog([p], { sort: "relevance" })[0];
    expect(row).toEqual(legacy);
    expect(catalogOfferSourceLabel(row.lowestOffer!)).toBe(catalogOfferSourceLabel(legacy.lowestOffer!));
    expect(classifyOfferProvenance(row.lowestOffer!).demonstration).toBe(true);
    expect(p).toEqual(before); expect(scoreVariant(p.variants[0])).toEqual(scoreVariant(before.variants[0]));
    expect(hashProductFacts(buildProductFacts(p, p.variants[0]))).toBe(hash);
  });
  it("keeps missing/unknown prices null and stable at the end of both price sorts", () => {
    const unknown = oneOfferProduct(); unknown.variants[0].offers[0].source = "unknown";
    const empty = structuredClone(phones[1]); empty.variants.forEach((v) => { v.offers = []; });
    for (const sort of ["price_asc", "price_desc"] as const) {
      const rows = searchPhoneCatalog([unknown, phones[2], empty], { sort });
      expect(rows.map((r) => r.product.id)).toEqual([phones[2].id, unknown.id, empty.id]);
      expect(rows.slice(1).every((r) => r.displayLowestPrice === null)).toBe(true);
    }
  });
  it("chooses the next eligible Catalog Offer without rounding a rejected cheaper price or changing the Score engine", () => {
    const p = oneOfferProduct(); const first = p.variants[0].offers[0];
    p.variants[0].offers = [{ ...first, price: 1.001 }, { ...first, id: "own-valid-record", price: 1100 }];
    const row = searchPhoneCatalog([p], { sort: "price_asc" })[0];
    expect(row.lowestOffer?.id).toBe("own-valid-record"); expect(row.displayLowestPrice).toBe(1100);
    expect(row.valueScore).toBe(scoreVariant(p.variants[0]).total);
    expect(searchPhoneCatalog([p], { maxPrice: 100, sort: "price_asc" })).toEqual([]);
  });
  it.each(["expired", "offline_fixture"])("does not bypass K2-B %s refusal", (scenario) => {
    vi.spyOn(observation, "observeCatalogOffer").mockImplementation((p, o) => ({ ...observe(p, o),
      ...(scenario === "expired" ? { observedAt: "2000-01-01T00:00:00Z", validUntil: "2000-01-02T00:00:00Z" } : { origin: "offline_fixture" as const }),
    }));
    expect(searchPhoneCatalog([oneOfferProduct()], { sort: "relevance" })[0].displayLowestPrice).toBeNull();
  });
});
