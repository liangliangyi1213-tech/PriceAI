import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  getProductBySlug: vi.fn(),
  resolveCatalogImageForProduct: vi.fn(),
  getProductInsight: vi.fn(),
  getVariantPriceHistoryViewModel: vi.fn(),
}));

vi.mock("@/lib/catalog/repository", () => ({ getProducts: async () => [await mocks.getProductBySlug()] }));
vi.mock("@/lib/catalog-images/service", () => ({ resolveCatalogImageForProduct: mocks.resolveCatalogImageForProduct }));
vi.mock("@/lib/ai/product-insight", () => ({ getProductInsight: mocks.getProductInsight }));
vi.mock("@/lib/price-history/service", () => ({ getVariantPriceHistoryViewModel: mocks.getVariantPriceHistoryViewModel }));
vi.mock("@/components/layout/site-header", () => ({ SiteHeader: () => <header /> }));
vi.mock("@/components/layout/site-footer", () => ({ SiteFooter: () => <footer /> }));
vi.mock("@/components/product/product-insight-panel", () => ({
  ProductInsightPanel: ({ usesDemonstrationData }: { usesDemonstrationData?: boolean }) => (
    <div>{usesDemonstrationData ? "demo-insight-boundary" : "recorded-insight-boundary"}</div>
  ),
}));
vi.mock("@/components/price-history/price-history-panel", () => ({ PriceHistoryPanel: () => null }));
vi.mock("@/components/compare/compare-selection", () => ({ CompareToggleButton: () => null, CompareBar: () => null }));

import { phones } from "@/data/phones";
import ProductPage from "./page";
import { SearchProductCard } from "@/components/search/search-product-card";
import { searchPhoneCatalog } from "@/lib/search/products";
import { scoreCatalogVariant } from "@/lib/scoring/catalog-score";

describe("product detail Catalog primary image", () => {
  it("follows the actual search-card URL to the same non-first price and Score", async () => {
    const product = structuredClone(phones[0]);
    product.variants[1].offers.forEach((offer) => { offer.price = 1000; });
    const row = searchPhoneCatalog([product], { sort: "relevance" })[0];
    const card = renderToStaticMarkup(<SearchProductCard row={row} compareSlugs={[product.slug]} compareVariants={{ [product.slug]: product.variants[0].id }} />);
    const href = card.match(/href="([^"]+)"/)![1].replaceAll("&amp;", "&");
    const query = Object.fromEntries(new URL(href, "https://fixture.test").searchParams);
    mocks.getProductBySlug.mockResolvedValue(product);
    mocks.resolveCatalogImageForProduct.mockResolvedValue({ kind: "none", source: "none", url: null });
    mocks.getProductInsight.mockResolvedValue({}); mocks.getVariantPriceHistoryViewModel.mockResolvedValue(null);
    const html = renderToStaticMarkup(await ProductPage({ params: Promise.resolve({ slug: product.slug }), searchParams: Promise.resolve(query) }));
    expect(html).toContain("512GB · 白色"); expect(html).toContain("¥1,000");
    expect(html).toContain(`PriceAI 评分：${scoreCatalogVariant(product, product.variants[1].id).total}`);
    expect(html).toContain(`name="variant.${product.slug}"`);
    expect(html).toContain(`value="${product.variants[0].id}"`);
    expect(mocks.getVariantPriceHistoryViewModel).toHaveBeenLastCalledWith(product.variants[1].id);
  });
  it("routes a non-first viewing Variant to offers, Score, AI and history", async () => {
    const product = phones[0], variant = product.variants[1];
    mocks.getProductBySlug.mockResolvedValue(product);
    mocks.resolveCatalogImageForProduct.mockResolvedValue({ kind: "none", source: "none", url: null });
    mocks.getProductInsight.mockResolvedValue({});
    mocks.getVariantPriceHistoryViewModel.mockResolvedValue(null);
    const html = renderToStaticMarkup(await ProductPage({ params: Promise.resolve({ slug: product.slug }), searchParams: Promise.resolve({ viewVariant: variant.id }) }));
    expect(html).toContain("512GB · 白色");
    expect(mocks.getProductInsight).toHaveBeenLastCalledWith(product, variant);
    expect(mocks.getVariantPriceHistoryViewModel).toHaveBeenLastCalledWith(variant.id);
  });
  it("resolves the explicitly selected Variant before rendering the product hero", async () => {
    const product = phones.find((item) => item.slug === "xiaomi-15")!;
    const variant = product.variants[0];
    mocks.getProductBySlug.mockResolvedValue(product);
    mocks.resolveCatalogImageForProduct.mockResolvedValue({
      kind: "image", source: "approved_product", url: "https://img.alicdn.com/detail-xiaomi.jpg", imageId: "image-xiaomi", platform: "taobao",
    });
    mocks.getProductInsight.mockResolvedValue({});
    mocks.getVariantPriceHistoryViewModel.mockResolvedValue(null);

    const html = renderToStaticMarkup(await ProductPage({ params: Promise.resolve({ slug: product.slug }) }));

    expect(mocks.resolveCatalogImageForProduct).toHaveBeenCalledWith({
      productId: product.id,
      variantId: variant.id,
      legacyImage: product.image,
    });
    expect(html).toContain("https://img.alicdn.com/detail-xiaomi.jpg");
    expect(html).toContain("demo-insight-boundary");
  });
});
