import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  events: [] as string[],
  getProducts: vi.fn(),
  getLivePinduoduoOffers: vi.fn(),
  getLiveTaobaoOffers: vi.fn(),
  resolveCatalogImagesForProducts: vi.fn(),
}));

vi.mock("@/lib/catalog/repository", () => ({ getProducts: mocks.getProducts }));
vi.mock("@/lib/search/pinduoduo-live-service", () => ({ getLivePinduoduoOffers: mocks.getLivePinduoduoOffers }));
vi.mock("@/lib/search/taobao-live-service", () => ({ getLiveTaobaoOffers: mocks.getLiveTaobaoOffers }));
vi.mock("@/lib/catalog-images/service", () => ({ resolveCatalogImagesForProducts: mocks.resolveCatalogImagesForProducts }));
vi.mock("@/components/layout/site-header", () => ({ SiteHeader: () => <header /> }));
vi.mock("@/components/layout/site-footer", () => ({ SiteFooter: () => <footer /> }));
vi.mock("@/components/compare/compare-selection", () => ({
  CompareBar: () => null,
  CompareToggleButton: () => null,
}));

import { phones } from "@/data/phones";
import type { LivePinduoduoOffer } from "@/lib/search/pinduoduo-live-offer";
import type { LiveTaobaoProductOffer } from "@/lib/search/taobao-live-offer";
import Page from "./page";

function liveOffer(): LivePinduoduoOffer {
  return {
    productId: phones[0].id,
    variantId: null,
    productMatch: { status: "matched", evidenceSource: "title_only", productId: phones[0].id },
    variantMatch: { status: "insufficient_evidence", evidenceSource: "title_only", variantId: null },
    goodsId: "live-page-1",
    title: "页面实时商品",
    image: null,
    merchant: "页面商家",
    merchantType: null,
    hasCoupon: false,
    providerIndicators: [],
    price: 6_999,
    source: "live",
    fetchedAt: "2026-09-05T00:00:00.000Z",
    relevance: 500,
  };
}

function liveTaobaoOffer(): LiveTaobaoProductOffer {
  return {
    productId: phones[0].id,
    variantId: null,
    itemId: "tb-page-1",
    title: "页面淘宝实时商品",
    image: null,
    merchant: "淘宝页面商家",
    salePrice: 6999,
    promotionPrice: null,
    promotionTags: [],
    providerIndicators: [],
    productUrl: "https://s.click.taobao.com/page",
    source: "live",
  };
}

beforeEach(() => {
  mocks.events.length = 0;
  mocks.getProducts.mockReset().mockImplementation(async () => {
    mocks.events.push("catalog");
    return [phones[0]];
  });
  mocks.getLivePinduoduoOffers.mockReset().mockImplementation(async () => {
    mocks.events.push("live");
    return new Map([[phones[0].id, [liveOffer()]]]);
  });
  mocks.getLiveTaobaoOffers.mockReset().mockImplementation(async () => {
    mocks.events.push("taobao");
    return new Map([[phones[0].id, [liveTaobaoOffer()]]]);
  });
  mocks.resolveCatalogImagesForProducts.mockReset().mockImplementation(async (inputs: Array<{ productId: string; variantId: string | null }>) =>
    inputs.map((input) => ({
      ...input,
      resolution: {
        kind: "image",
        source: "approved_product",
        url: "https://img.alicdn.com/search-primary.jpg",
        imageId: "image-search",
        platform: "taobao",
      },
    })),
  );
});

describe("search page live Pinduoduo integration", () => {
  it("loads the catalog before live offers and passes live results into the search rows", async () => {
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ q: "iPhone 16 Pro" }) }));

    expect(mocks.events[0]).toBe("catalog");
    expect(new Set(mocks.events.slice(1))).toEqual(new Set(["live", "taobao"]));
    expect(mocks.getLivePinduoduoOffers).toHaveBeenCalledWith([phones[0]], "iPhone 16 Pro", expect.any(Function));
    expect(mocks.getLiveTaobaoOffers).toHaveBeenCalledWith([phones[0]], expect.any(Function));
    expect(html).toContain("页面实时商品");
    expect(html).toContain("¥6,999");
    expect(html).toContain("页面淘宝实时商品");
    expect(html).toContain("实时平台报价");
    expect(html.indexOf("</article>")).toBeLessThan(html.indexOf("实时平台报价"));
    expect(html).toContain("https://img.alicdn.com/search-primary.jpg");
    expect(mocks.resolveCatalogImagesForProducts).toHaveBeenCalledWith([
      expect.objectContaining({ productId: phones[0].id, variantId: null }),
    ]);
  });

  it("keeps catalog and PDD results visible when the Taobao service fails", async () => {
    mocks.getLiveTaobaoOffers.mockRejectedValue(new Error("private Taobao failure"));

    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ q: "iPhone 16 Pro" }) }));

    expect(html).toContain(phones[0].name);
    expect(html).toContain("页面实时商品");
    expect(html).not.toContain("private Taobao failure");
    expect(html).toContain("淘宝：平台暂不可用");
  });

  it("keeps successful no-match distinct from a platform deadline while retaining Catalog", async () => {
    mocks.getLivePinduoduoOffers.mockImplementation(async (_products, _query, observe) => { observe(phones[0].id, "no_match"); return new Map(); });
    mocks.getLiveTaobaoOffers.mockImplementation(async (_products, observe) => { observe(phones[0].id, "timeout"); return new Map(); });
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ q: "iPhone 16 Pro" }) }));
    expect(html).toContain(phones[0].name);
    expect(html).toContain("拼多多：暂无符合条件的商品");
    expect(html).toContain("淘宝：请求超时");
  });

  it("skips the live lookup for an empty query and preserves the catalog fallback", async () => {
    mocks.getLivePinduoduoOffers.mockRejectedValue(new Error("must not be called"));
    mocks.getLiveTaobaoOffers.mockRejectedValue(new Error("must not be called"));

    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({}) }));

    expect(mocks.events).toEqual(["catalog"]);
    expect(mocks.getLivePinduoduoOffers).not.toHaveBeenCalled();
    expect(mocks.getLiveTaobaoOffers).not.toHaveBeenCalled();
    expect(html).toContain(phones[0].name);
    expect(html).not.toContain("实时拼多多报价");
  });

  it("keeps phone filters and live services for a recognized phone product", async () => {
    const xiaomi15 = phones.find((product) => product.slug === "xiaomi-15")!;
    mocks.getProducts.mockResolvedValue([xiaomi15]);

    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ q: "小米15" }) }));

    expect(html).toContain("手机");
    expect(html).toContain("小米");
    expect(mocks.getLivePinduoduoOffers).toHaveBeenCalledWith([xiaomi15], "小米15", expect.any(Function));
    expect(mocks.getLiveTaobaoOffers).toHaveBeenCalledWith([xiaomi15], expect.any(Function));
  });

  it("resolves the English Xiaomi alias to the same Catalog product and phone context", async () => {
    const xiaomi15 = phones.find((product) => product.slug === "xiaomi-15")!;
    mocks.getProducts.mockResolvedValue([xiaomi15]);

    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ q: "Xiaomi 15" }) }));

    expect(html).toContain(xiaomi15.name);
    expect(html).toContain("· 1 件商品");
    expect(mocks.getLivePinduoduoOffers).toHaveBeenCalledWith([xiaomi15], "Xiaomi 15", expect.any(Function));
    expect(mocks.getLiveTaobaoOffers).toHaveBeenCalledWith([xiaomi15], expect.any(Function));
  });

  it("presents Xiaomi and REDMI as separate brand filters", async () => {
    const xiaomi15 = phones.find((product) => product.slug === "xiaomi-15")!;
    const redmiK80 = phones.find((product) => product.slug === "xiaomi-redmi-k80")!;
    mocks.getProducts.mockResolvedValue([xiaomi15, redmiK80]);

    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ category: "phones" }) }));

    expect(html).toContain('type="checkbox" name="brand" value="小米"');
    expect(html).toContain('type="checkbox" name="brand" value="REDMI"');
  });

  it("uses a generic category state for clothing without phone facets or phone live services", async () => {
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ q: "衣服" }) }));

    expect(html).toContain("服饰");
    expect(html).toContain("尚未建立完整的服饰商品目录和决策模型");
    expect(html).not.toContain("Apple");
    expect(html).not.toContain("手机</");
    expect(html).not.toContain("最低性价比分数");
    expect(mocks.getLivePinduoduoOffers).not.toHaveBeenCalled();
    expect(mocks.getLiveTaobaoOffers).not.toHaveBeenCalled();
  });

  it("treats an unknown explicit category as all without phone capabilities", async () => {
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ q: "iPhone 16", category: "not-real" }) }));

    expect(html).toContain("全部商品");
    expect(html).not.toContain("Apple</label>");
    expect(html).not.toContain("最低性价比分数");
    expect(mocks.getLivePinduoduoOffers).not.toHaveBeenCalled();
    expect(mocks.getLiveTaobaoOffers).not.toHaveBeenCalled();
  });

  it("renders a Chinese empty state without falling back to an unrelated ranking", async () => {
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ q: "不存在的严格型号" }) }));

    expect(html).toContain("没有找到符合条件的商品");
    expect(html).not.toContain("手机性价比榜");
    expect(html).not.toContain("热门榜单");
  });

  it("explains that Catalog quotes and product-level live references have different comparability", async () => {
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ q: "iPhone 16 Pro" }) }));

    expect(html).toContain("Catalog 已收录报价按明确规格比较");
    expect(html).toContain("商品级参考价不代表同规格报价");
  });

  it("uses the K2-B Catalog price boundary on the real search page without hiding the Product", async () => {
    const product = structuredClone(phones[0]);
    product.variants.forEach((v) => v.offers.forEach((o) => { o.price = 1.001; }));
    mocks.getProducts.mockResolvedValue([product]);
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ category: "phones" }) }));
    expect(html).toContain(product.name);
    expect(html).toContain("暂无有效报价");
    expect(mocks.getLivePinduoduoOffers).not.toHaveBeenCalled();
    expect(mocks.getLiveTaobaoOffers).not.toHaveBeenCalled();
    const filtered = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ category: "phones", maxPrice: "100" }) }));
    expect(filtered).toContain("没有找到符合条件的商品");
  });

});
