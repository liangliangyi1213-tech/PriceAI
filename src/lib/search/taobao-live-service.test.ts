import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { phones } from "@/data/phones";
import { TaobaoAdapter } from "@/lib/platforms/taobao-adapter";
import { matchTaobaoPhoneOffer } from "@/lib/platforms/taobao-matching";
import type { LiveTaobaoOffer } from "@/lib/platforms/taobao-client";
import type { Product } from "@/types/catalog";

import { createLiveTaobaoService, type TaobaoLiveOfferCache } from "./taobao-live-service";

function product(slug: string): Product {
  return phones.find((item) => item.slug === slug)!;
}

function offer(title: string, overrides: Partial<LiveTaobaoOffer> = {}): LiveTaobaoOffer {
  return {
    itemId: "tb-live-1",
    title,
    shortTitle: null,
    brandName: "小米",
    categoryId: "1512",
    categoryName: "手机",
    shopTitle: "小米授权店",
    sellerId: "seller-1",
    pictUrl: "https://img.alicdn.com/xiaomi-15-main.jpg",
    smallImages: ["https://img.alicdn.com/xiaomi-15-small.jpg"],
    reservePrice: 4999,
    salePrice: 4299,
    promotionPrice: 3999,
    promotionTagList: ["官方立减", "地区补贴"],
    govSubsidy: null,
    annualVol: 1000,
    totalSales: 1200,
    clickUrl: "https://s.click.taobao.com/example",
    variantId: null,
    ...overrides,
  };
}

function adapterWith(items: LiveTaobaoOffer[]) {
  return new TaobaoAdapter({
    client: { searchPhoneGoods: async () => ({ items, rawCount: items.length }) },
  });
}

describe("live Taobao product offers", () => {
  it("preserves a matched listing with missing optional shop data and records its response observation time", async () => {
    const target = product("xiaomi-15");
    const service = createLiveTaobaoService({
      adapter: adapterWith([offer("Xiaomi 小米15 全新手机", { shopTitle: "", clickUrl: "https://unknown.example/item" })]),
      now: () => Date.parse("2026-12-08T01:02:03.000Z"),
    });
    const results = await service([target]);
    expect(results.get(target.id)?.[0]).toMatchObject({
      merchant: "", productUrl: null, variantId: null, fetchedAt: "2026-12-08T01:02:03.000Z",
    });
  });
  it("publishes a strictly matched Xiaomi 15 listing without inventing a variant", async () => {
    const target = product("xiaomi-15");
    const service = createLiveTaobaoService({ adapter: adapterWith([offer("Xiaomi 小米15 全新手机")]) });

    const result = await service([target]);

    expect(result.get(target.id)).toEqual([expect.objectContaining({
      productId: target.id,
      itemId: "tb-live-1",
      salePrice: 4299,
      promotionPrice: 3999,
      variantId: null,
      providerIndicators: [
        { kind: "taobao_annual_volume", displayText: "1000", numericValue: 1000, period: "annual", usage: "display_only" },
        { kind: "taobao_affiliate_promotion_30d", value: 1200, period: "last_30_days", usage: "display_only" },
      ],
      image: expect.objectContaining({
        platform: "taobao",
        externalProductId: "tb-live-1",
        url: "https://img.alicdn.com/xiaomi-15-main.jpg",
        alt: "小米 15",
      }),
    })]);
    expect(target.image).toBe("/phone-placeholder.svg");
  });

  it("does not publish iPhone 16 Pro Max for iPhone 16 Pro", async () => {
    const target = product("apple-iphone-16-pro");
    const source = offer("Apple iPhone 16 Pro Max 国行全新手机", { brandName: "Apple" });
    const service = createLiveTaobaoService({ adapter: adapterWith([source]) });

    expect((await service([target])).get(target.id)).toBeUndefined();
  });

  it("does not publish mixed-model ambiguous listings", async () => {
    const target = product("apple-iphone-16-pro");
    const source = offer("Apple iPhone 16 Pro / iPhone 16 Pro Max 多型号可选", { brandName: "Apple" });
    const service = createLiveTaobaoService({ adapter: adapterWith([source]) });

    expect((await service([target])).get(target.id)).toBeUndefined();
  });

  it("does not publish compact iPhone 16 Pro and 16 Pro Max mixed-model listings", async () => {
    const target = product("apple-iphone-16-pro");
    const source = offer("Apple iPhone16Pro / 16ProMax 多型号可选", { brandName: "Apple" });
    const service = createLiveTaobaoService({ adapter: adapterWith([source]) });

    expect((await service([target])).get(target.id)).toBeUndefined();
  });

  it("returns an empty result when Taobao fails", async () => {
    const service = createLiveTaobaoService({
      adapter: { searchPhoneOffersForProduct: async () => { throw new Error("private provider failure"); } },
    });

    expect(await service([product("xiaomi-15")])).toEqual(new Map());
  });

  it("returns an empty result when Taobao exceeds the request deadline", async () => {
    const target = product("xiaomi-15");
    const cacheKey = `${target.id}:${target.name.normalize("NFKC").trim().toLowerCase()}`;
    const cache: TaobaoLiveOfferCache = new Map([[cacheKey, {
      expiresAt: 999,
      offers: [{
        productId: target.id, variantId: null, itemId: "stale-item", title: "过期报价", image: null,
        merchant: "商家", salePrice: 1, promotionPrice: null, promotionTags: [], providerIndicators: [],
        productUrl: null, source: "live",
      }],
    }]]);
    const service = createLiveTaobaoService({
      adapter: { searchPhoneOffersForProduct: () => new Promise(() => undefined) },
      cache,
      now: () => 1_000,
      timeoutMs: 5,
    });

    expect(await service([target])).toEqual(new Map());
    expect(cache.size).toBe(0);
  });

  it("aborts the underlying request when its deadline expires", async () => {
    let requestSignal: AbortSignal | undefined;
    const service = createLiveTaobaoService({
      adapter: {
        searchPhoneOffersForProduct: (_target, _searchOptions, requestOptions?: { signal?: AbortSignal }) => new Promise((_resolve, reject) => {
          requestSignal = requestOptions?.signal;
          requestOptions?.signal?.addEventListener("abort", () => reject(new Error("request aborted")), { once: true });
        }),
      },
      timeoutMs: 5,
    });

    await expect(service([product("xiaomi-15")])).resolves.toEqual(new Map());
    expect(requestSignal).toBeInstanceOf(AbortSignal);
    expect(requestSignal?.aborted).toBe(true);
  });

  it("does not abort a request that completes before its deadline", async () => {
    let requestSignal: AbortSignal | undefined;
    const service = createLiveTaobaoService({
      adapter: {
        searchPhoneOffersForProduct: async (_target, _searchOptions, requestOptions?: { signal?: AbortSignal }) => {
          requestSignal = requestOptions?.signal;
          return [];
        },
      },
      timeoutMs: 100,
    });

    await service([product("xiaomi-15")]);

    expect(requestSignal).toBeInstanceOf(AbortSignal);
    expect(requestSignal?.aborted).toBe(false);
  });

  it("isolates one product failure while retaining another product's live result", async () => {
    const xiaomi = product("xiaomi-15");
    const redmi = product("xiaomi-redmi-k80");
    const service = createLiveTaobaoService({
      adapter: {
        searchPhoneOffersForProduct: async (target) => {
          if (target.id === xiaomi.id) throw new Error("one listing request failed");
          const redmiOffer = offer("REDMI K80 全新手机", { brandName: "REDMI", itemId: "tb-redmi-k80" });
          return [{ offer: redmiOffer, match: matchTaobaoPhoneOffer(redmiOffer, redmi) }];
        },
      },
    });

    const results = await service([xiaomi, redmi]);

    expect(results.has(xiaomi.id)).toBe(false);
    expect(results.get(redmi.id)?.[0]?.itemId).toBe("tb-redmi-k80");
  });
});
