import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { phones } from "@/data/phones";
import { TaobaoAdapter } from "@/lib/platforms/taobao-adapter";
import { parseTaobaoMaterialResponse } from "@/lib/platforms/taobao-client";
import { parsePinduoduoSearchResponse } from "@/lib/platforms/pinduoduo-client";
import { createLiveTaobaoService } from "./taobao-live-service";
import { createLivePinduoduoService } from "./pinduoduo-live-service";
import type { LiveCoverageReport } from "./live-coverage-diagnostics";
import { summarizeLivePageCoverage } from "./live-coverage-diagnostics";
import { searchCatalog } from "./products";

const product = phones.find((item) => item.slug === "apple-iphone-16-pro")!;
const rows = [
  ...Array.from({ length: 6 }, (_, i) => ({ item_id: `private-${i}`, title: "Apple iPhone 16 Pro 全新手机", zk_final_price: "7999" })),
  { item_id: "private-0", title: "Apple iPhone 16 Pro 全新手机", zk_final_price: "7999" },
  { item_id: "private-case", title: "Apple iPhone 16 Pro 手机壳", zk_final_price: "99" },
  { item_id: "private-max", title: "Apple iPhone 16 Pro Max 全新手机", zk_final_price: "8999" },
  { item_id: "private-mixed", title: "iPhone 16 Pro / 16 Pro Max 全新手机", zk_final_price: "8999" },
  { item_id: "private-price", title: "Apple iPhone 16 Pro 全新手机", zk_final_price: "0" },
];
const taobaoResponse = () => parseTaobaoMaterialResponse({ tbk_dg_material_optional_upgrade_response: { result_list: { map_data: rows } } });
const pddResponse = () => parsePinduoduoSearchResponse({ goods_search_response: { goods_list: rows.map((row) => ({
  goods_id: row.item_id, goods_name: row.title, min_normal_price: Number(row.zk_final_price) * 100,
})) } });

describe("aggregate live coverage diagnostics (offline fixtures only)", () => {
  it("measures only final page rows, not PDD matches for Catalog products removed by filters", async () => {
    const pdd = await createLivePinduoduoService({ diagnostic: () => {}, coverage: () => {},
      client: { searchGoods: async () => pddResponse(), getRecommendedGoods: vi.fn() } })([product], "iPhone 16 Pro");
    const tb = await createLiveTaobaoService({ coverage: () => {}, adapter: new TaobaoAdapter({ client: { searchPhoneGoods: async () => taobaoResponse() } }) })([product]);
    const normal = summarizeLivePageCoverage(searchCatalog([product], { sort: "relevance" }, pdd, tb), "offline_fixture");
    expect(normal).toMatchObject({ source: "offline_fixture", products: 1, platforms: {
      pinduoduo: { delivered: 6, referenceDelivered: 6, initiallyVisible: 3, expandable: 3 },
      taobao: { delivered: 6, referenceDelivered: 6, initiallyVisible: 3, expandable: 3 },
    } });
    const filtered = summarizeLivePageCoverage(searchCatalog([product], { sort: "relevance", maxPrice: 1 }, pdd, tb), "offline_fixture");
    expect(pdd.get(product.id)).toHaveLength(6);
    expect(filtered).toMatchObject({ products: 0, platforms: { pinduoduo: { delivered: 0 }, taobao: { delivered: 0 } } });
    expect(JSON.stringify(normal)).not.toMatch(/private-|iPhone|productId/);
  });
  it("counts Taobao actual response rows, strict outcomes, duplicates and page-delivered references without leaking identities", async () => {
    const reports: LiveCoverageReport[] = [];
    const request = vi.fn().mockResolvedValue(taobaoResponse());
    const service = createLiveTaobaoService({ adapter: new TaobaoAdapter({ client: { searchPhoneGoods: request } }),
      coverageSource: "offline_fixture", coverage: (report) => reports.push(report) });
    const offers = await service([product]);
    expect(offers.get(product.id)).toHaveLength(6);
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ platform: "taobao", source: "offline_fixture", status: "matched", cache: "miss",
      requests: { attempted: 1, succeeded: 1, failed: 0, rawCandidates: 11, parsedCandidates: 10 },
      parseObservations: { missing_identity: 0, missing_title: 0, invalid_price: 1 },
      selection: { inputPairs: 10, productMatched: 7, eligible: 7, deduplicated: 6, delivered: 6, referenceDelivered: 6, initiallyVisible: 3 },
      rejections: { accessory: 1, model: 1, multiple_models: 1, category: 0 },
      missingOptional: { image: 10, shop: 10, link: 10 } });
    expect(reports[0].losses).toContainEqual({ stage: "parse", count: 1, unit: "response_rows" });
    expect(reports[0].losses).toContainEqual({ stage: "duplicate", count: 1, unit: "candidate_product_pairs" });
    expect(JSON.stringify(reports)).not.toMatch(/private-|iPhone|https:|7999|goodsSign|token|"title":|productId/);
    await service([product]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(reports[1]).toMatchObject({ cache: "hit", requests: { attempted: 0, succeeded: 0, rawCandidates: null, parsedCandidates: null },
      selection: { inputPairs: null, delivered: 6 } });
  });
  it("reuses PDD selection counters and separates variant observations from product rejection", async () => {
    const reports: LiveCoverageReport[] = [];
    const client = { searchGoods: vi.fn().mockResolvedValue(pddResponse()), getRecommendedGoods: vi.fn() };
    const service = createLivePinduoduoService({ client, diagnostic: () => {}, coverageSource: "offline_fixture", coverage: (r) => reports.push(r) });
    await service([product], "iPhone 16 Pro");
    expect(reports[0]).toMatchObject({ platform: "pinduoduo", status: "matched", source: "offline_fixture",
      requests: { attempted: 1, succeeded: 1, rawCandidates: 11, parsedCandidates: 10 },
      parseObservations: { missing_identity: 0, missing_title: 0, invalid_price: 1 },
      selection: { inputPairs: 10, eligible: 7, deduplicated: 6, delivered: 6, referenceDelivered: 6 },
      rejections: { accessory: 1, suffix: 2, brand: null }, variantObservations: { ambiguous: 7 } });
    await service([product], "iPhone 16 Pro");
    expect(reports[1]).toMatchObject({ cache: "hit", requests: { attempted: 0, rawCandidates: null }, selection: { inputPairs: 10, delivered: 6 } });
    expect(client.searchGoods).toHaveBeenCalledTimes(1);
    expect(client.getRecommendedGoods).not.toHaveBeenCalled();
  });
  it.each(["taobao", "pinduoduo"] as const)("distinguishes disabled, unavailable, no-match and timeout for %s", async (platform) => {
    const reports: LiveCoverageReport[] = [];
    const common = { coverage: (r: LiveCoverageReport) => reports.push(r), coverageSource: "offline_fixture" as const };
    if (platform === "taobao") {
      await createLiveTaobaoService({ ...common, adapter: null })([product]);
      await createLiveTaobaoService({ ...common, adapter: { searchPhoneOffersForProduct: async () => { throw new Error("private-secret"); } } })([product]);
      await createLiveTaobaoService({ ...common, adapter: { searchPhoneOffersForProduct: async () => [] } })([product]);
      await createLiveTaobaoService({ ...common, timeoutMs: 1, adapter: { searchPhoneOffersForProduct: () => new Promise(() => {}) } })([product]);
    } else {
      const diagnostic = () => {};
      await createLivePinduoduoService({ ...common, diagnostic, client: null })([product], "iPhone 16 Pro");
      await createLivePinduoduoService({ ...common, diagnostic, client: { searchGoods: async () => { throw new Error("private-secret"); }, getRecommendedGoods: vi.fn() } })([product], "iPhone 16 Pro");
      const empty = parsePinduoduoSearchResponse({ goods_search_response: { goods_list: [] } });
      await createLivePinduoduoService({ ...common, diagnostic, client: { searchGoods: async () => empty, getRecommendedGoods: async () => empty } })([product], "iPhone 16 Pro");
      await createLivePinduoduoService({ ...common, diagnostic, timeoutMs: 1, client: { searchGoods: () => new Promise(() => {}), getRecommendedGoods: vi.fn() } })([product], "iPhone 16 Pro");
    }
    expect(reports.map((r) => r.status)).toEqual(["not_configured", "unavailable", "no_match", "timeout"]);
    expect(reports[0].requests.attempted).toBe(0);
    expect(reports[3].requests).toMatchObject({ attempted: 1, succeeded: 0, failed: 1, rawCandidates: null });
    expect(JSON.stringify(reports)).not.toContain("private-secret");
  });
  it("diagnostic observer failure cannot discard otherwise usable offers; injected data is unverified by default", async () => {
    const reports: LiveCoverageReport[] = [];
    const adapter = new TaobaoAdapter({ client: { searchPhoneGoods: async () => taobaoResponse() } });
    const service = createLiveTaobaoService({ adapter, coverage: (r) => { reports.push(r); throw new Error("observer failed"); } });
    expect((await service([product])).get(product.id)).toHaveLength(6);
    expect(reports[0].source).toBe("unverified");
  });
  it("does not invent raw/parse totals for a custom adapter without response observations", async () => {
    const reports: LiveCoverageReport[] = [];
    await createLiveTaobaoService({ adapter: { searchPhoneOffersForProduct: async () => [] }, coverage: (r) => reports.push(r) })([product]);
    expect(reports[0]).toMatchObject({ requests: { attempted: 1, succeeded: 1, rawCandidates: null, parsedCandidates: null },
      parseObservations: { missing_identity: null, missing_title: null, invalid_price: null }, selection: { inputPairs: 0 } });
  });
  it("reports malformed and required-field failures without preserving rejected row data", async () => {
    const reports: LiveCoverageReport[] = [];
    const parsed = parseTaobaoMaterialResponse({ tbk_dg_material_optional_upgrade_response: { result_list: { map_data: [
      rows[0], { ...rows[0], item_id: null }, { ...rows[0], title: "" }, { ...rows[0], zk_final_price: "0" }, null,
    ] } } });
    await createLiveTaobaoService({ adapter: new TaobaoAdapter({ client: { searchPhoneGoods: async () => parsed } }), coverage: (r) => reports.push(r) })([product]);
    expect(reports[0]).toMatchObject({ requests: { rawCandidates: 5, parsedCandidates: 1 },
      parseObservations: { missing_identity: 1, missing_title: 1, invalid_price: 1, invalid_record: 1 }, selection: { delivered: 1 } });
    expect(JSON.stringify(reports)).not.toContain("private-");
  });
  it("default logs drop provider messages and identifiers on failure", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      const failure = Object.assign(new Error("private-secret"), { providerCode: 400, providerSubCode: "private-token",
        providerSubMessage: "private-secret signed query", providerRequestId: "private-request" });
      await createLivePinduoduoService({ client: { searchGoods: async () => { throw failure; }, getRecommendedGoods: vi.fn() } })([product], "iPhone 16 Pro");
      expect(JSON.stringify(log.mock.calls)).not.toMatch(/private-|iPhone|signed query/);
      expect(log.mock.calls).toContainEqual(["[live-coverage]", expect.stringContaining('"status":"unavailable"')]);
    } finally { log.mockRestore(); }
  });
  it("reports delivery-limit loss separately and does not duplicate counts or facts across products", async () => {
    const reports: LiveCoverageReport[] = [];
    const many = parseTaobaoMaterialResponse({ tbk_dg_material_optional_upgrade_response: { result_list: { map_data:
      Array.from({ length: 24 }, (_, i) => ({ ...rows[0], item_id: `private-${i}` })) } } });
    const request = vi.fn().mockResolvedValue(many);
    const other = phones.find((p) => p.slug === "xiaomi-15")!;
    const service = createLiveTaobaoService({ adapter: new TaobaoAdapter({ client: { searchPhoneGoods: request } }), coverage: (r) => reports.push(r) });
    const results = await service([product, other]);
    expect(results.get(product.id)).toHaveLength(20);
    expect(results.has(other.id)).toBe(false);
    expect(reports).toHaveLength(2);
    expect(reports.find((r) => r.status === "matched")?.losses).toContainEqual({ stage: "delivery_limit", count: 4, unit: "candidate_product_pairs" });
    expect(reports.find((r) => r.status === "no_match")?.rejections.brand).toBe(24);
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("counts each PDD search page and recommendation response, but not provider estimated total hits", async () => {
    const reports: LiveCoverageReport[] = [];
    const one = parsePinduoduoSearchResponse({ goods_search_response: { total_count: 999, goods_list: [{ goods_id: "private-case", goods_name: "iPhone 16 Pro 手机壳", min_normal_price: 10000 }] } });
    const empty = parsePinduoduoSearchResponse({ goods_search_response: { goods_list: [] } });
    const request = vi.fn().mockResolvedValueOnce(one).mockResolvedValueOnce(empty);
    await createLivePinduoduoService({ diagnostic: () => {}, client: { searchGoods: request, getRecommendedGoods: vi.fn() }, coverage: (r) => reports.push(r) })([product], "iPhone 16 Pro");
    expect(reports[0]).toMatchObject({ status: "no_match", requests: { attempted: 2, succeeded: 2, rawCandidates: 1, parsedCandidates: 1 }, rejections: { accessory: 1 } });
    const recommend = vi.fn().mockResolvedValue(pddResponse());
    await createLivePinduoduoService({ diagnostic: () => {}, client: { searchGoods: async () => empty, getRecommendedGoods: recommend }, coverage: (r) => reports.push(r) })([product], "iPhone 16 Pro");
    expect(reports[1]).toMatchObject({ requests: { attempted: 2, succeeded: 2, rawCandidates: 11, parsedCandidates: 10 } });
    expect(recommend).toHaveBeenCalledTimes(1);
  });
  it.each(["taobao", "pinduoduo"] as const)("expired %s cache emits a new measured request instead of replaying old statistics", async (platform) => {
    const reports: LiveCoverageReport[] = [];
    let now = 1_800_000_000_000;
    const common = { now: () => now, coverage: (r: LiveCoverageReport) => reports.push(r) };
    if (platform === "taobao") {
      const request = vi.fn().mockResolvedValue(taobaoResponse());
      const service = createLiveTaobaoService({ ...common, adapter: new TaobaoAdapter({ client: { searchPhoneGoods: request } }) });
      await service([product]); now += 600_001; await service([product]); expect(request).toHaveBeenCalledTimes(2);
    } else {
      const request = vi.fn().mockResolvedValue(pddResponse());
      const service = createLivePinduoduoService({ ...common, diagnostic: () => {}, client: { searchGoods: request, getRecommendedGoods: vi.fn() } });
      await service([product], "iPhone 16 Pro"); now += 600_001; await service([product], "iPhone 16 Pro"); expect(request).toHaveBeenCalledTimes(2);
    }
    expect(reports.map((r) => r.cache)).toEqual(["miss", "miss"]);
    expect(reports[1].requests.rawCandidates).toBe(11);
  });
});
