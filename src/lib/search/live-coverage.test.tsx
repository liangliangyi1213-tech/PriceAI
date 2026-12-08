import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { phones } from "@/data/phones";
import { parseTaobaoMaterialResponse } from "@/lib/platforms/taobao-client";
import { parsePinduoduoSearchResponse } from "@/lib/platforms/pinduoduo-client";
import { TaobaoAdapter } from "@/lib/platforms/taobao-adapter";
import { createLiveTaobaoService } from "./taobao-live-service";
import { createLivePinduoduoService } from "./pinduoduo-live-service";
import { prepareLiveTaobaoOffers } from "./taobao-live-presentation";
import { selectLivePinduoduoOffersWithDiagnostics } from "./pinduoduo-live-offer";
import { LiveTaobaoOffers } from "@/components/search/live-taobao-offers";
import { LivePinduoduoOffers } from "@/components/search/live-pinduoduo-offers";
import { searchCatalog } from "./products";
import { LiveSearchOffers } from "@/components/search/live-search-offers";

const product = phones[0];
const title = "Apple iPhone 16 Pro 全新手机";
const raw = Array.from({ length: 6 }, (_, index) => ({ item_id: `fixture-${index}`, title, shop_title: index === 0 ? null : "测试店铺",
  zk_final_price: "7999", pict_url: null }));
const tbRows = [...raw, { ...raw[1] },
  { ...raw[1], item_id: "case", title: `${title} 手机壳` },
  { ...raw[1], item_id: "max", title: "Apple iPhone 16 Pro Max 全新手机" },
  { ...raw[1], item_id: "mixed", title: "iPhone 16 Pro / 16 Pro Max 全新手机" },
  { ...raw[1], item_id: "price", zk_final_price: "0" }, { ...raw[1], item_id: null }, { ...raw[1], title: "" },
];

describe("offline live coverage funnel (synthetic fixtures, not platform measurements)", () => {
  it("preserves distinct Taobao listing identities through parser, strict matcher, service and expandable UI", async () => {
    const response = parseTaobaoMaterialResponse({ tbk_dg_material_optional_upgrade_response: { result_list: { map_data: tbRows } } });
    const adapter = new TaobaoAdapter({ client: { searchPhoneGoods: vi.fn().mockResolvedValue(response) } });
    const matched = await adapter.searchPhoneOffersForProduct(product);
    const service = createLiveTaobaoService({ adapter });
    const offers = (await service([product])).get(product.id) ?? [];
    const prepared = prepareLiveTaobaoOffers(offers);
    const html = renderToStaticMarkup(<LiveTaobaoOffers productName={product.name} offers={offers}/>);
    const metrics = { raw: tbRows.length, parsed: response.items.length, strictMatched: matched.filter((item) => item.match.status === "matched").length,
      rejected: matched.filter((item) => item.match.status === "rejected").length,
      unmatched: matched.filter((item) => item.match.status === "unmatched").length,
      ambiguous: matched.filter((item) => item.match.status === "ambiguous").length,
      service: offers.length, expandable: prepared.length, initiallyVisible: (html.match(/data-live-offer-card=/g) ?? []).length };
    console.info("offline-taobao-coverage", metrics);
    console.info("offline-taobao-optional-fields", { parsedMissingImage: response.items.filter((item) => !item.pictUrl && !item.smallImages.length).length,
      parsedMissingShop: response.items.filter((item) => !item.shopTitle).length, parsedMissingLink: response.items.filter((item) => !item.clickUrl).length });
    expect(metrics).toEqual({ raw: 13, parsed: 10, strictMatched: 7, rejected: 1, unmatched: 1, ambiguous: 1, service: 6, expandable: 6, initiallyVisible: 3 });
    expect(html).toContain("查看其余 3 条淘宝报价");
    expect(offers.every((item) => item.variantId === null)).toBe(true);
    expect(offers.some((item) => !item.merchant && !item.image && !item.productUrl)).toBe(true);
    expect(searchCatalog([product], { sort: "relevance" }, undefined, new Map([[product.id, offers]]))[0].displayLowestPrice)
      .toBe(searchCatalog([product], { sort: "relevance" })[0].displayLowestPrice);
  });
  it("retains already-returned PDD candidates beyond the old five-item cutoff", async () => {
    const rows = tbRows.map((item) => ({ goods_id: item.item_id, goods_name: item.title, mall_name: item.shop_title,
      min_normal_price: Number(item.zk_final_price) * 100 }));
    const parsed = parsePinduoduoSearchResponse({ goods_search_response: { goods_list: rows } });
    const selected = selectLivePinduoduoOffersWithDiagnostics([product], "iPhone 16 Pro", parsed.goods, 20);
    const client = { searchGoods: vi.fn().mockResolvedValue(parsed), getRecommendedGoods: vi.fn() };
    const offers = (await createLivePinduoduoService({ client, diagnostic: () => {} })([product], "iPhone 16 Pro")).get(product.id) ?? [];
    const html = renderToStaticMarkup(<LivePinduoduoOffers product={product} offers={offers}/>);
    console.info("offline-pdd-coverage", { raw: rows.length, parsed: parsed.goods.length, eligible: selected.diagnostics.eligibleCount,
      unique: selected.diagnostics.deduplicatedCount, service: offers.length, initiallyVisible: (html.match(/data-live-offer-card=/g) ?? []).length,
      accessory: selected.diagnostics.accessoryPairCount, unrelated: selected.diagnostics.unrelatedPairCount });
    console.info("offline-pdd-reasons", { model: selected.diagnostics.modelMismatchPairCount, suffix: selected.diagnostics.suffixMismatchPairCount,
      storageConflict: selected.diagnostics.variantStorageMismatchCount, colorConflict: selected.diagnostics.variantColorMismatchCount,
      missingImage: parsed.goods.filter((item) => !item.goodsImageUrl && !item.goodsThumbnailUrl).length, missingShop: parsed.goods.filter((item) => !item.mallName).length,
      listingLinksUnavailable: parsed.goods.length });
    expect(offers).toHaveLength(6);
    expect(html).toContain("查看其余 3 条拼多多报价");
    expect(client.searchGoods).toHaveBeenCalledTimes(1); expect(client.getRecommendedGoods).not.toHaveBeenCalled();
    expect(offers.every((item) => item.variantId === null)).toBe(true);
    const tb = parseTaobaoMaterialResponse({ tbk_dg_material_optional_upgrade_response: { result_list: { map_data: tbRows } } });
    const tbAdapter = new TaobaoAdapter({ client: { searchPhoneGoods: vi.fn().mockResolvedValue(tb) } });
    const tbOffers = (await createLiveTaobaoService({ adapter: tbAdapter })([product])).get(product.id) ?? [];
    const combined = renderToStaticMarkup(<LiveSearchOffers product={product} pinduoduoOffers={offers} taobaoOffers={tbOffers}/>);
    expect((combined.match(/data-live-offer-card=/g) ?? []).length).toBe(6);
    expect(combined).toContain("查看其余 3 条拼多多报价"); expect(combined).toContain("查看其余 3 条淘宝报价");
  });
  it("deduplicates by item identity before the cap and keeps a whole richer record without synthesizing facts", async () => {
    const response = parseTaobaoMaterialResponse({ tbk_dg_material_optional_upgrade_response: { result_list: { map_data: [
      ...Array.from({ length: 26 }, (_, index) => ({ ...raw[1], item_id: `fixture-${index}` })),
      { ...raw[1], item_id: "fixture-0", pict_url: "https://img.alicdn.com/fixture.jpg" },
    ] } } });
    const request = vi.fn().mockResolvedValue(response);
    const adapter = new TaobaoAdapter({ client: { searchPhoneGoods: request } });
    const offers = (await createLiveTaobaoService({ adapter })([product])).get(product.id) ?? [];
    expect(offers).toHaveLength(20); expect(request).toHaveBeenCalledTimes(1);
    expect(offers.find((item) => item.itemId === "fixture-0")?.image).not.toBeNull();
  });
  it.each([
    ["xiaomi-15", "Xiaomi 15", "小米15 全新手机"], ["xiaomi-15", "小米15", "Xiaomi 15 全新手机"],
    ["xiaomi-redmi-k80", "红米 K80", "REDMI K80 全新手机"],
    ["apple-iphone-16-pro", "iPhone 16 Pro", "Apple iPhone 16 Pro 全新手机"],
    ["huawei-mate-70-pro", "Huawei Mate70Pro", "华为 Mate70Pro 全新手机"],
    ["oppo-find-x8", "OPPO Find X8", "OPPO FindX8 全新手机"],
    ["vivo-x200", "vivo X200", "vivo X200 全新手机"],
  ])("keeps strict PDD product matches with known aliases for %s / %s", (slug, query, name) => {
    const target = phones.find((item) => item.slug === slug)!;
    const parsed = parsePinduoduoSearchResponse({ goods_search_response: { goods_list: [{ goods_id: "fixture", goods_name: name, min_normal_price: 500000 }] } });
    const result = selectLivePinduoduoOffersWithDiagnostics([target], query, parsed.goods);
    expect(result.offers.get(target.id)).toHaveLength(1);
    expect(result.offers.get(target.id)![0].variantId).toBeNull();
  });
  it.each([
    ["xiaomi-15", "小米15", "REDMI K80 全新手机"],
    ["xiaomi-redmi-k80", "红米K80", "Xiaomi 15 全新手机"],
    ["apple-iphone-16-pro", "iPhone16Pro", "iPhone16Pro / 16ProMax 全新手机"],
    ["xiaomi-15", "小米15", "小米15 Ultra 全新手机"],
    ["apple-iphone-16-pro", "iPhone16Pro", "iPhone16Pro 手机壳"],
    ["apple-iphone-16-pro", "iPhone16Pro", "iPhone16Pro 维修屏幕总成"],
    ["oppo-find-x8", "OPPO Find X8", "OPPO FindX8 Ultra 全新手机"],
    ["oppo-find-x8", "OPPO Find X8", "OPPO FindX80 全新手机"],
  ])("does not increase coverage by accepting conflicts/accessories: %s / %s / %s", (slug, query, name) => {
    const target = phones.find((item) => item.slug === slug)!;
    const parsed = parsePinduoduoSearchResponse({ goods_search_response: { goods_list: [{ goods_id: "fixture", goods_name: name, min_normal_price: 500000 }] } });
    expect(selectLivePinduoduoOffersWithDiagnostics([target], query, parsed.goods).offers.size).toBe(0);
  });
});
