import { describe, expect, it } from "vitest";

import { phones } from "@/data/phones";
import { searchCatalog, type ProductSearchRow } from "@/lib/search/products";
import type { Product } from "@/types/catalog";

import { buildHomeDailyHighlights, buildHomeDiscoveryItems, buildHomeRecommendationFeed } from "./home-feed";

function rowForCategory(category: string): ProductSearchRow {
  const row = searchCatalog([phones[0]], { sort: "relevance" })[0];
  return { ...row, product: { ...row.product, category } as Product };
}

describe("home recommendation feed", () => {
  it("uses a neutral heading without claiming popularity when no personalization result exists", () => {
    const rows = searchCatalog(phones, { sort: "score_desc" });
    const feed = buildHomeRecommendationFeed(rows);

    expect(feed.mode).toBe("fallback");
    expect(feed.heading).toBe("已收录商品推荐");
    expect(feed.description).toContain("暂无足够的个性化数据");
    expect(feed.items).toHaveLength(4);
  });

  it("only labels a feed personalized when both preferences and personalized rows exist", () => {
    const rows = searchCatalog(phones, { sort: "score_desc" });
    const withoutResults = buildHomeRecommendationFeed(rows, {
      signals: { searchKeywords: ["小米"] },
    });
    const personalized = buildHomeRecommendationFeed(rows, {
      signals: { searchKeywords: ["小米"] },
      personalizedRows: [rows[1]],
    });

    expect(withoutResults.heading).toBe("已收录商品推荐");
    expect(personalized.mode).toBe("personalized");
    expect(personalized.heading).toBe("为你推荐");
    expect(personalized.items).toEqual([rows[1]]);
  });

  it("keeps daily highlights distinct from the recommendation fallback", () => {
    const rows = searchCatalog(phones, { sort: "score_desc" });
    const daily = buildHomeDailyHighlights(rows);
    const feed = buildHomeRecommendationFeed(rows, {
      excludedProductIds: daily.map((item) => item.row.product.id),
    });

    expect(daily).toHaveLength(2);
    expect(daily.every((item) => item.reason.length > 0)).toBe(true);
    expect(feed.items.some((row) => daily.some((item) => item.row.product.id === row.product.id))).toBe(false);
  });

  it("uses a neutral discovery reason when one product has insufficient score readiness in a mixed feed", () => {
    const scored = structuredClone(phones[0]);
    const unscored = structuredClone(phones[1]);
    unscored.variants[0].offers = unscored.variants[0].offers.map((offer) => ({ ...offer, source: "platform_sync" }));
    const rows = searchCatalog([scored, unscored], { sort: "score_desc" });
    const highlights = buildHomeDailyHighlights(rows, 2);

    expect(rows[0].valueScore).not.toBeNull();
    expect(rows[1].valueScore).toBeNull();
    expect(highlights[1].reason).not.toContain("PriceAI 性价比分");
  });

  it("derives discovery categories from the shared registry rather than phones", () => {
    const items = buildHomeDiscoveryItems([
      rowForCategory("clothing"),
      rowForCategory("laptop"),
      rowForCategory("headphones"),
      rowForCategory("appliance"),
    ]);

    expect(items.map((item) => item.category)).toEqual(["服饰", "电脑", "耳机", "家电"]);
    expect(items.every((item) => item.image === null)).toBe(true);
    expect(items.every((item) => item.reasonText.length > 0)).toBe(true);
    expect(items.some((item) => item.reasonType === "多平台价差")).toBe(true);
    expect(items.every((item) => item.href.startsWith("/products/"))).toBe(true);
  });

  it("preserves a usable catalog image in the category-agnostic discovery model", () => {
    const row = rowForCategory("clothing");
    const withImage = {
      ...row,
      product: { ...row.product, image: "https://catalog.example.test/product.webp" },
    };

    const [item] = buildHomeDiscoveryItems([withImage]);

    expect(item).toMatchObject({
      category: "服饰",
      image: "https://catalog.example.test/product.webp",
      title: row.product.name,
    });
  });

  it("describes recorded or demonstration discovery facts as collected rather than verified or real-time", () => {
    const items = buildHomeDiscoveryItems(searchCatalog(phones, { sort: "score_desc" }));
    const reasons = items.map((item) => item.reasonText).join(" ");

    expect(reasons).not.toMatch(/已核验|正式报价|实时最低价/);
    expect(reasons).toContain("已收录");
  });

  it("does not derive a discovery price spread from unknown provenance", () => {
    const product = structuredClone(phones[0]);
    product.variants[0].offers = product.variants[0].offers.map((offer, index) => ({
      ...offer,
      source: index === 0 ? "mock" : "unrecognized-source",
      price: index === 0 ? 100 : 10_000 + index,
    }));
    const rows = searchCatalog([product, product], { sort: "score_desc" });
    const items = buildHomeDiscoveryItems(rows);

    expect(items.some((item) => item.reasonType === "多平台价差")).toBe(false);
    expect(items.map((item) => item.reasonText).join(" ")).not.toContain("最高与最低相差");
  });
});
