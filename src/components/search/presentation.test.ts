import { describe, expect, it } from "vitest";
import { phones } from "@/data/phones";
import type { LivePinduoduoOffer } from "@/lib/search/pinduoduo-live-offer";
import { searchCatalog } from "@/lib/search/products";
import * as presentation from "./presentation";

function liveOffer(overrides: Partial<LivePinduoduoOffer> = {}): LivePinduoduoOffer {
  return {
    productId: phones[0].id,
    variantId: null,
    productMatch: { status: "matched", evidenceSource: "title_only", productId: phones[0].id },
    variantMatch: { status: "insufficient_evidence", evidenceSource: "title_only", variantId: null },
    goodsId: "live-1",
    title: "Apple iPhone 16 256GB",
    image: { platform: "pinduoduo", externalProductId: "live-1", url: "https://img.pddpic.com/live-phone.jpg", alt: "iPhone 16 Pro" },
    merchant: "品牌好店",
    merchantType: 1,
    hasCoupon: true,
    couponAmount: 200,
    couponMinOrderAmount: 1_000,
    extraCouponAmount: 50,
    providerIndicators: [
      { kind: "pdd_realtime_sales_tip", displayText: "近2小时已拼100+件", usage: "display_only" },
      { kind: "pdd_sales_tip", displayText: "已拼1.2万+", usage: "display_only" },
    ],
    price: 6_999,
    source: "live",
    fetchedAt: "2026-09-05T00:00:00.000Z",
    relevance: 500,
    ...overrides,
  };
}

describe("search presentation", () => {
  it("labels Mock/seed offers as demo data and does not equate synchronization with real-time verification", () => {
    const demoOffers = phones[0].variants[0].offers;
    const synchronizedOffers = demoOffers.map((offer) => ({
      ...offer,
      source: "platform_sync",
      url: "https://example.test/catalog-offer",
    }));

    expect(presentation.catalogOfferSourceDisclosure(demoOffers)).toBe("演示数据，非实时平台价格");
    expect(presentation.catalogOfferSourceDisclosure(synchronizedOffers)).toBe("平台同步记录，非实时平台价格");
  });

  it("labels every Catalog offer from its own source and explains demo-based scores", () => {
    const [demo, synchronized] = phones[0].variants[0].offers;
    const platformSync = { ...synchronized, source: "platform_sync", url: "#" };

    expect(presentation.catalogOfferSourceLabel(demo)).toBe("演示数据，非实时平台价格");
    expect(presentation.catalogOfferSourceLabel(platformSync)).toBe("平台同步记录，非实时平台价格");
    expect(presentation.catalogOfferSourceDisclosure([demo, platformSync])).toBe("包含不同来源的 Catalog 记录，非实时平台价格");
    expect(presentation.catalogScoreSourceDisclosure([demo, platformSync])).toBe("评分包含演示 Catalog 报价，仅供参考，不代表实时购买结论。售后项使用 PriceAI 统一算法基准，不代表平台售后承诺。");
    expect(presentation.catalogScoreSourceDisclosure([platformSync])).toBe("报价来源或事实完整度不足，暂不形成 PriceAI 评分。售后项使用 PriceAI 统一算法基准，不代表平台售后承诺。");
  });

  it("labels the deterministic legacy SQL seed identity as demonstration data", () => {
    const offer = {
      ...phones[0].variants[0].offers[0],
      id: `${phones[0].variants[0].id}-jd`,
      seller: "品牌旗舰店",
      title: "官方正品",
      source: "catalog",
      url: "#",
    };

    expect(presentation.catalogOfferSourceLabel(offer)).toBe("演示数据，非实时平台价格");
  });

  it("presents only validated live image, provider indicators, and coupon facts", () => {
    expect(presentation.livePinduoduoOfferFacts(liveOffer())).toEqual({
      image: { platform: "pinduoduo", externalProductId: "live-1", url: "https://img.pddpic.com/live-phone.jpg", alt: "iPhone 16 Pro" },
      indicatorLabels: ["平台实时提示：近2小时已拼100+件", "平台提示：已拼1.2万+"],
      couponLabels: ["有券", "券额 ¥200", "使用门槛 ¥1,000", "额外优惠 ¥50"],
    });
  });

  it("omits absent live facts", () => {
    expect(presentation.livePinduoduoOfferFacts(liveOffer({
      image: null,
      hasCoupon: false,
      couponAmount: undefined,
      couponMinOrderAmount: undefined,
      extraCouponAmount: undefined,
      providerIndicators: [],
    }))).toEqual({ image: null, indicatorLabels: [], couponLabels: [] });
  });

  it("bases the opinion on the next-lowest same-variant platform, not the highest", () => {
    const row = searchCatalog([phones[0]], { sort: "relevance" })[0];
    expect(presentation.purchaseOpinion(row)).toBe("Catalog 同规格最低报价比第二低报价低 ¥200，可以优先比较。");
  });
  it("does not claim all platforms have equal prices when only the two cheapest tie", () => {
    const product = structuredClone(phones[0]);
    product.variants[0].offers[1].price = 7599;
    expect(presentation.purchaseOpinion(searchCatalog([product], { sort: "relevance" })[0]))
      .toBe("Catalog 中多个平台标识同为最低报价，建议核对服务与购买条件。");
  });
  it("does not invent a price advantage from one platform or missing data", () => {
    const product = structuredClone(phones[0]);
    product.variants = [{ ...product.variants[0], offers: [product.variants[0].offers[0]] }];
    expect(presentation.purchaseOpinion(searchCatalog([product], { sort: "relevance" })[0]))
      .toBe("当前仅有 1 个 Catalog 已收录可比报价，无法计算与第二低价的差额。");
    product.variants = [];
    expect(presentation.purchaseOpinion(searchCatalog([product], { sort: "relevance" })[0]))
      .toBe("当前没有足够的 Catalog 已收录可比报价，暂不作购买判断。");
  });
  it("keeps an unknown offer visible but excludes it from search-card purchase comparison", () => {
    const product = structuredClone(phones[0]);
    product.variants[0].offers.push({
      ...product.variants[0].offers[0],
      id: "unknown-cheapest",
      platform: "来源待确认",
      price: 1,
      source: "unrecognized-source",
    });
    const row = searchCatalog([product], { sort: "relevance" })[0];

    expect(presentation.productCardDetails(row).offers.map((offer) => offer.id)).toContain("unknown-cheapest");
    expect(row.lowestOffer?.id).not.toBe("unknown-cheapest");
    expect(presentation.purchaseOpinion(row)).toBe("Catalog 同规格最低报价比第二低报价低 ¥200，可以优先比较。");
  });

  it("does not compare an unknown offer when it leaves only one comparable Catalog quote", () => {
    const product = structuredClone(phones[0]);
    product.variants[0].offers = [
      product.variants[0].offers[0],
      { ...product.variants[0].offers[1], source: "unrecognized-source", price: 1 },
    ];

    expect(presentation.purchaseOpinion(searchCatalog([product], { sort: "relevance" })[0]))
      .toBe("当前仅有 1 个 Catalog 已收录可比报价，无法计算与第二低价的差额。");
  });

  it("uses real-time wording only for explicit live provenance", () => {
    const source = phones[0].variants[0].offers[0];
    expect(presentation.catalogOfferSourceLabel({ ...source, source: "verified_platform", url: "https://example.test/item" }))
      .toBe("已核验平台记录，非实时平台价格");
    expect(presentation.catalogOfferSourceLabel({ ...source, source: "live_platform", url: "https://example.test/item" }))
      .toBe("平台实时价格");
  });
  it("keeps query, filters and compare selections when sorting", () => {
    expect(presentation.searchHref({ query: "茶 & 杯", category: "clothing", brands: ["A", "B"], minPrice: 0, maxPrice: 500, minScore: 70, sort: "relevance" }, ["a", "b"], { sort: "price_asc" }))
      .toBe("/search?q=%E8%8C%B6+%26+%E6%9D%AF&category=clothing&brand=A&brand=B&minPrice=0&maxPrice=500&minScore=70&sort=price_asc&compare=a&compare=b");
  });
  it("clears only filters while preserving keyword and comparison", () => {
    expect(presentation.searchHref({ query: "杯", sort: "relevance" }, ["a"]))
      .toBe("/search?q=%E6%9D%AF&sort=relevance&compare=a");
  });
  it("shows all valid platforms for the lowest-price variant, not mixed specifications", () => {
    const product = structuredClone(phones[0]);
    product.variants[1].offers[0].price = 100;
    product.variants[1].offers.push({ ...product.variants[1].offers[0], id: "invalid", platform: "无效", price: 0 });
    const row = searchCatalog([product], { sort: "relevance" })[0];
    const detail = presentation.productCardDetails(row);
    expect(detail.variant?.id).toBe(product.variants[1].id);
    expect(detail.offers.map((offer) => [offer.platform, offer.price])).toEqual([["京东", 100], ["拼多多", 8499], ["淘宝", 8699]]);
  });
  it("deduplicates each platform using its lowest valid price without mutating catalog", () => {
    const product = structuredClone(phones[0]);
    product.variants[0].offers.push({ ...product.variants[0].offers[0], id: "cheaper", price: 500 });
    const before = JSON.stringify(product);
    const detail = presentation.productCardDetails(searchCatalog([product], { sort: "relevance" })[0]);
    expect(detail.offers.map((offer) => offer.price)).toEqual([500, 7599, 7799]);
    expect(JSON.stringify(product)).toBe(before);
  });
  it("returns no prices or variant when no valid offer exists", () => {
    const product = { ...phones[0], variants: [] };
    expect(presentation.productCardDetails(searchCatalog([product], { sort: "relevance" })[0])).toEqual({ variant: undefined, offers: [] });
  });
  it("uses generic category labels for new categories", () => {
    expect(presentation.categoryLabel("phone")).toBe("手机");
    expect(presentation.categoryLabel("家居生活")).toBe("家居生活");
  });
});
