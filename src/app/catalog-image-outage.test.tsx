import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  getProducts: vi.fn(),
  getProductBySlug: vi.fn(),
  getProductInsight: vi.fn(),
  getVariantPriceHistoryViewModel: vi.fn(),
  getLivePinduoduoOffers: vi.fn(),
  getLiveTaobaoOffers: vi.fn(),
}));

vi.mock("@/lib/catalog/repository", () => ({
  getProducts: mocks.getProducts,
  getProductBySlug: mocks.getProductBySlug,
}));
vi.mock("@/lib/catalog-images/repository", () => {
  class CatalogImageRepositoryError extends Error {}
  class SupabaseCatalogImageRepository {
    async getApprovedPrimaries(): Promise<never> { throw new CatalogImageRepositoryError(); }
    async getApprovedPrimariesForProducts(): Promise<never> { throw new CatalogImageRepositoryError(); }
  }
  return { CatalogImageRepositoryError, SupabaseCatalogImageRepository };
});
vi.mock("@/lib/ai/product-insight", () => ({ getProductInsight: mocks.getProductInsight }));
vi.mock("@/lib/price-history/service", () => ({ getVariantPriceHistoryViewModel: mocks.getVariantPriceHistoryViewModel }));
vi.mock("@/lib/search/pinduoduo-live-service", () => ({ getLivePinduoduoOffers: mocks.getLivePinduoduoOffers }));
vi.mock("@/lib/search/taobao-live-service", () => ({ getLiveTaobaoOffers: mocks.getLiveTaobaoOffers }));
vi.mock("@/components/layout/site-header", () => ({ SiteHeader: () => null }));
vi.mock("@/components/layout/site-footer", () => ({ SiteFooter: () => null }));
vi.mock("@/components/search/search-form", () => ({ SearchForm: () => null }));
vi.mock("@/components/home/hero-discovery", () => ({ HeroDiscovery: () => <div>home-content</div> }));
vi.mock("@/components/home/featured-products", () => ({ FeaturedProducts: () => null }));
vi.mock("@/components/home/shopping-discovery", () => ({ ShoppingDiscovery: () => null }));
vi.mock("@/components/home/capabilities", () => ({ Capabilities: () => null }));
vi.mock("@/components/home/home-category-nav", () => ({ HomeCategoryNav: () => null }));
vi.mock("@/components/compare/compare-selection", () => ({ CompareBar: () => null, CompareToggleButton: () => null }));
vi.mock("@/components/search/search-filters", () => ({ SearchFilters: () => null }));
vi.mock("@/components/search/results-search", () => ({ ResultsSearch: () => null }));
vi.mock("@/components/search/results-toolbar", () => ({ ResultsToolbar: () => null }));
vi.mock("@/components/search/live-search-offers", () => ({ LiveSearchOffers: () => null }));
vi.mock("@/components/search/search-product-card", () => ({
  SearchProductCard: ({ row }: { row: { product: { name: string } } }) => <div>{row.product.name}</div>,
}));
vi.mock("@/components/product/product-decision-hero", () => ({
  ProductDecisionHero: ({ product }: { product: { name: string } }) => <div>{product.name}</div>,
}));
vi.mock("@/components/product/platform-offers", () => ({ PlatformOffers: () => null }));
vi.mock("@/components/product/product-insight-panel", () => ({ ProductInsightPanel: () => null }));
vi.mock("@/components/product/product-specifications", () => ({ ProductSpecifications: () => null }));
vi.mock("@/components/price-history/price-history-panel", () => ({ PriceHistoryPanel: () => null }));

import { phones } from "@/data/phones";
import Home from "./page";
import SearchPage from "./search/page";
import ProductPage from "./products/[slug]/page";
import RankingsPage from "./rankings/phones/page";

describe("consumer pages tolerate optional Catalog image repository outages", () => {
  beforeEach(() => {
    const product = phones.find((item) => item.slug === "xiaomi-15")!;
    mocks.getProducts.mockReset().mockResolvedValue([product]);
    mocks.getProductBySlug.mockReset().mockResolvedValue(product);
    mocks.getProductInsight.mockReset().mockResolvedValue({});
    mocks.getVariantPriceHistoryViewModel.mockReset().mockResolvedValue(null);
    mocks.getLivePinduoduoOffers.mockReset().mockResolvedValue(new Map());
    mocks.getLiveTaobaoOffers.mockReset().mockResolvedValue(new Map());
  });

  it("keeps the homepage available and renders its Catalog content", async () => {
    const html = renderToStaticMarkup(await Home());
    expect(html).toContain("home-content");
  });

  it("keeps search results available when the shared image repository fails", async () => {
    const product = phones.find((item) => item.slug === "xiaomi-15")!;
    const html = renderToStaticMarkup(await SearchPage({ searchParams: Promise.resolve({ q: "小米15" }) }));
    expect(html).toContain(product.name);
    expect(html).toContain("1 件商品");
  });

  it("keeps product details available when the shared image repository fails", async () => {
    const product = phones.find((item) => item.slug === "xiaomi-15")!;
    const html = renderToStaticMarkup(await ProductPage({ params: Promise.resolve({ slug: product.slug }) }));
    expect(html).toContain(product.name);
  });

  it("keeps phone rankings available when the shared image repository fails", async () => {
    const html = renderToStaticMarkup(await RankingsPage());
    expect(html).toContain("小米 15");
  });
});
