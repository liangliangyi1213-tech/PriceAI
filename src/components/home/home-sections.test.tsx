import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { phones } from "@/data/phones";
import { buildHomeDailyHighlights, buildHomeDiscoveryItems, buildHomeRecommendationFeed } from "@/lib/home/home-feed";
import { searchCatalog } from "@/lib/search/products";
import type { CatalogImageResolution } from "@/lib/catalog-images/types";
import { scoreCatalogVariant } from "@/lib/scoring/catalog-score";

const approvedCatalogImage: CatalogImageResolution = {
  kind: "image",
  source: "approved_product",
  url: "https://img.alicdn.com/catalog-primary.jpg",
  imageId: "image-1",
  platform: "taobao",
};

describe("home recommendation and discovery sections", () => {
  it("does not render a fake visual for an invalid catalog image", async () => {
    const { DiscoveryImage } = await import("./discovery-image");
    const invalid = renderToStaticMarkup(<DiscoveryImage image="/phone-placeholder.svg" title="示例商品" />);
    const valid = renderToStaticMarkup(<DiscoveryImage image="https://catalog.example.test/product.webp" title="示例商品" />);

    expect(invalid).toBe("");
    expect(valid).toContain("<img");
    expect(valid).toContain("catalog.example.test/product.webp");
  });

  it("labels recommendation fallback honestly and uses the generic ranking entry", async () => {
    const { FeaturedProducts } = await import("./featured-products");
    const feed = buildHomeRecommendationFeed(searchCatalog(phones, { sort: "score_desc" }));
    const html = renderToStaticMarkup(<FeaturedProducts feed={feed} imagesByProductId={new Map([[feed.items[0].product.id, approvedCatalogImage]])} />);

    expect(html).toContain("已收录商品推荐");
    expect(html).not.toMatch(/当前热门|热门值得买/);
    expect(html).not.toContain(">为你推荐<");
    expect(html).toContain("暂无足够的个性化数据");
    expect(html).toContain('data-mobile-scroll="contained"');
    expect(html).toContain("-mx-4");
    expect(html).toContain("scroll-px-4");
    expect(html).toContain("overscroll-x-contain");
    expect(html).toContain("min-w-[calc(100%-2rem)]");
    expect(html).toContain("左右滑动查看更多");
    expect(html).toContain('href="/rankings"');
    expect(html).not.toContain('href="/rankings/phones"');
    expect(html).toContain("https://img.alicdn.com/catalog-primary.jpg");
  });

  it("renders daily highlights with factual signals", async () => {
    const { HeroDiscovery } = await import("./hero-discovery");
    const highlights = buildHomeDailyHighlights(searchCatalog(phones, { sort: "score_desc" }));
    const html = renderToStaticMarkup(<HeroDiscovery highlights={highlights} imagesByProductId={new Map([[highlights[0].row.product.id, approvedCatalogImage]])} />);

    expect(html).toContain("今日值得关注");
    expect(html).toContain("已收录决策信息");
    expect(html).not.toContain("已核验决策信号");
    expect(html).toContain("个平台报价");
    expect(html).toContain("https://img.alicdn.com/catalog-primary.jpg");
  });

  it("keeps the non-first quote Variant, price and existing Score together", async () => {
    const { FeaturedProducts } = await import("./featured-products");
    const { HeroDiscovery } = await import("./hero-discovery");
    const product = structuredClone(phones[0]);
    product.variants[1].offers = product.variants[1].offers.map((offer) => ({ ...offer, price: 1000 }));
    const rows = searchCatalog([product], { sort: "score_desc" });
    const beforeRendering = structuredClone(rows);
    const row = rows[0];
    expect(row.selectedVariantId).toBe(product.variants[1].id);
    expect(row.lowestOffer?.variantId).toBe(row.selectedVariantId);
    expect(row.valueScore).toBe(scoreCatalogVariant(product, product.variants[1].id).total);
    const featured = renderToStaticMarkup(<FeaturedProducts feed={buildHomeRecommendationFeed(rows)} imagesByProductId={new Map()} />);
    const hero = renderToStaticMarkup(<HeroDiscovery highlights={buildHomeDailyHighlights(rows)} imagesByProductId={new Map()} />);
    for (const html of [featured, hero]) {
      expect(html).toContain("512GB · 白色 · 国行 · 全新");
      expect(html).not.toContain("256GB");
      expect(html).toContain("1,000");
      expect(html).toContain(`PriceAI 评分：${row.valueScore}`);
    }
    expect(rows).toEqual(beforeRendering);
  });

  it("does not inherit demonstration provenance from another Variant", async () => {
    const { FeaturedProducts } = await import("./featured-products");
    const { HeroDiscovery } = await import("./hero-discovery");
    const product = structuredClone(phones[0]);
    product.variants[1].offers = product.variants[1].offers.map((offer) => ({ ...offer, source: "platform_sync", price: 1000 }));
    const rows = searchCatalog([product], { sort: "score_desc" });
    for (const html of [
      renderToStaticMarkup(<FeaturedProducts feed={buildHomeRecommendationFeed(rows)} imagesByProductId={new Map()} />),
      renderToStaticMarkup(<HeroDiscovery highlights={buildHomeDailyHighlights(rows)} imagesByProductId={new Map()} />),
    ]) {
      expect(html).toContain("512GB · 白色");
      expect(html).toContain("平台同步记录，非实时平台价格");
      expect(html).not.toContain("演示数据");
      expect(html).not.toContain("评分：0");
    }
  });

  it.each(["mock", "seed", "catalog", "platform_sync", "unknown"])("shows %s provenance without inventing live prices", async (source) => {
    const { FeaturedProducts } = await import("./featured-products");
    const { HeroDiscovery } = await import("./hero-discovery");
    const product = structuredClone(phones[0]);
    product.variants = [product.variants[0]];
    product.variants[0].offers = product.variants[0].offers.map((offer) => ({ ...offer, source }));
    const rows = searchCatalog([product], { sort: "score_desc" });
    const featured = renderToStaticMarkup(<FeaturedProducts feed={buildHomeRecommendationFeed(rows)} imagesByProductId={new Map()} />);
    const hero = renderToStaticMarkup(<HeroDiscovery highlights={buildHomeDailyHighlights(rows)} imagesByProductId={new Map()} />);
    for (const html of [featured, hero]) {
      if (source === "mock" || source === "seed") {
        expect(html).toContain("演示数据，非实时平台价格");
        expect(html).toContain("评分含演示数据，仅供参考");
      } else if (source === "catalog") {
        expect(html).toContain("Catalog 已收录记录，非实时平台价格");
        expect(html).not.toContain("演示数据");
      } else if (source === "platform_sync") {
        expect(html).toContain("平台同步记录，非实时平台价格");
        expect(html).not.toContain("演示数据");
      } else {
        expect(html).toContain("暂无合格报价");
        expect(html).not.toContain("7,599");
      }
      expect(html).not.toMatch(/已核验|实时最低价|平台实时价格/);
    }
  });

  it("retains products with no eligible price and does not show a fake zero Score", async () => {
    const { FeaturedProducts } = await import("./featured-products");
    const { HeroDiscovery } = await import("./hero-discovery");
    const product = structuredClone(phones[0]);
    product.variants.forEach((variant) => { variant.offers = []; });
    const rows = searchCatalog([product], { sort: "score_desc" });
    for (const html of [
      renderToStaticMarkup(<FeaturedProducts feed={buildHomeRecommendationFeed(rows)} imagesByProductId={new Map()} />),
      renderToStaticMarkup(<HeroDiscovery highlights={buildHomeDailyHighlights(rows)} imagesByProductId={new Map()} />),
    ]) {
      expect(html).toContain(product.name);
      expect(html).toContain("暂无合格报价");
      expect(html).not.toMatch(/¥0|评分：0|256GB/);
    }
  });

  it("renders image-led discovery cards with category and factual reasons", async () => {
    const { ShoppingDiscovery } = await import("./shopping-discovery");
    const rows = searchCatalog(phones, { sort: "score_desc" }).slice(0, 4);
    const items = buildHomeDiscoveryItems(rows);
    const html = renderToStaticMarkup(<ShoppingDiscovery items={items} />);

    expect((html.match(/data-discovery-item=/g) ?? []).length).toBe(4);
    expect(html).not.toContain("商品图片待补充");
    expect(html).not.toContain("PriceAI 精选");
    expect(html).not.toContain("<img");
    expect(html).toContain("手机");
    expect(html).toContain("最高与最低相差");
    expect(html).toContain('data-mobile-scroll="contained"');
    expect(html).toContain("snap-mandatory");
    expect(html).toContain("scroll-px-4");
    expect(html).toContain("overscroll-x-contain");
    expect(html).toContain("min-w-[calc(100%-2rem)]");
    expect(html).toContain("左右滑动查看更多");
    expect(html).toContain('href="/rankings"');
    expect(html).not.toContain('href="/rankings/phones"');
    expect(html).not.toMatch(/已核验|正式报价|实时最低价/);
  });
});
