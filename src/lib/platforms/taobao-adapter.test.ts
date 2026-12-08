import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { TaobaoAdapter, mapTaobaoLiveOffer, createTaobaoPhoneSearchKeyword } from "./taobao-adapter";
import type { LiveTaobaoOffer } from "./taobao-client";
import { phones } from "@/data/phones";

const liveOffer: LiveTaobaoOffer = {
  itemId: "123456", title: "Apple iPhone 16 Pro", shortTitle: "iPhone 16 Pro", brandName: "Apple",
  categoryId: "1512", categoryName: "手机", shopTitle: "Apple 授权店", sellerId: "seller-1",
  pictUrl: "https://img.example.test/iphone.jpg", smallImages: [], reservePrice: 8999, salePrice: 7999,
  promotionPrice: 7499, promotionTagList: ["地区补贴"], govSubsidy: { tagName: "国家补贴", stateSubsidyInfo: null }, annualVol: 12000, totalSales: 12500,
  annualVolDisplayText: "1.2万+",
  clickUrl: "https://s.click.taobao.com/test",
  variantId: null,
};

describe("TaobaoAdapter", () => {
  it.each([
    ["huawei-mate-70-pro", "华为"], ["oppo-find-x8", "OPPO"], ["vivo-x200", "vivo"], ["xiaomi-redmi-k80", "REDMI"],
  ])("includes the actual consumer brand in the query for %s", (slug, brand) => {
    const keyword = createTaobaoPhoneSearchKeyword(phones.find((item) => item.slug === slug)!);
    expect(keyword.toLowerCase()).toContain(brand.toLowerCase());
    if (brand === "REDMI") expect(keyword).not.toContain("小米");
  });
  it("uses salePrice as the comparable adapter price and retains conditional promotion price only as metadata", () => {
    const mapped = mapTaobaoLiveOffer(liveOffer);

    expect(mapped).toMatchObject({
      provenance: "live_platform", platform: "taobao", externalProductId: "123456", title: "Apple iPhone 16 Pro", price: 7999,
      originalPrice: 8999, shopName: "Apple 授权店", productUrl: "https://s.click.taobao.com/test",
      providerIndicators: [
        { kind: "taobao_annual_volume", displayText: "1.2万+", period: "annual", usage: "display_only" },
        { kind: "taobao_affiliate_promotion_30d", value: 12500, period: "last_30_days", usage: "display_only" },
      ],
    });
    expect(mapped).not.toHaveProperty("sales");
    expect(mapped.externalVariantId).toBeUndefined();
    expect(mapped.sourceMetadata).toMatchObject({ reservePrice: 8999, salePrice: 7999, promotionPrice: 7499, govSubsidyTag: "国家补贴" });
  });

  it("does not fabricate SKU variants while searching a product-specific phone query", async () => {
    const searchPhoneGoods = vi.fn().mockResolvedValue({ items: [liveOffer] });
    const adapter = new TaobaoAdapter({
      client: { searchPhoneGoods },
    });

    const results = await adapter.searchPhoneOffersForProduct(phones.find((product) => product.slug === "xiaomi-15")!, { minPrice: 2500 });

    expect(results).toHaveLength(1);
    expect(results[0].offer.variantId).toBeNull();
    expect(searchPhoneGoods).toHaveBeenCalledWith("小米15 手机", expect.objectContaining({ startPrice: 2500 }));
  });

  it("passes the caller's AbortSignal through the phone search adapter", async () => {
    const controller = new AbortController();
    const searchPhoneGoods = vi.fn().mockResolvedValue({ items: [], rawCount: 0 });
    const adapter = new TaobaoAdapter({ client: { searchPhoneGoods } });

    await adapter.searchPhoneOffersForProduct(phones.find((product) => product.slug === "xiaomi-15")!, {}, {
      signal: controller.signal,
    });

    expect(searchPhoneGoods).toHaveBeenCalledWith("小米15 手机", expect.any(Object), { signal: controller.signal });
  });

  it("uses the generic client boundary without forcing a phone category for generic searches", async () => {
    const searchGoods = vi.fn().mockResolvedValue({ items: [liveOffer], rawCount: 1 });
    const searchPhoneGoods = vi.fn().mockResolvedValue({ items: [], rawCount: 0 });
    const adapter = new TaobaoAdapter({ client: { searchGoods, searchPhoneGoods } });

    const results = await adapter.searchProducts("秋季衣服");

    expect(results).toHaveLength(1);
    expect(searchGoods).toHaveBeenCalledWith("秋季衣服", expect.not.objectContaining({ categoryId: "1512" }));
    expect(searchPhoneGoods).not.toHaveBeenCalled();
  });

  it("converts upstream failures into a safe platform error", async () => {
    const adapter = new TaobaoAdapter({
      client: {
        searchGoods: vi.fn().mockRejectedValue(new Error("Authorization: private-token")),
        searchPhoneGoods: vi.fn().mockResolvedValue({ items: [], rawCount: 0 }),
      },
    });

    await expect(adapter.searchProducts("iPhone 16 Pro")).rejects.toMatchObject({
      name: "PlatformRequestError",
      message: "淘宝平台请求失败，请稍后重试。",
    });
  });
});
