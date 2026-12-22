import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({ product: undefined as unknown, mode: "cache", calls: vi.fn(), read: vi.fn(), write: vi.fn(), generate: vi.fn() }));
vi.mock("@/lib/catalog/repository", () => ({ getProducts: async () => [state.product] }));
vi.mock("@/lib/catalog-images/service", () => ({ resolveCatalogImageForProduct: async () => ({ kind: "none", source: "none", url: null, imageId: null, platform: null }) }));
vi.mock("@/lib/price-history/service", () => ({ getVariantPriceHistoryViewModel: async () => null }));
vi.mock("@/components/price-history/price-history-panel", () => ({ PriceHistoryPanel: () => null }));
vi.mock("@/components/layout/site-header", () => ({ SiteHeader: () => null }));
vi.mock("@/components/layout/site-footer", () => ({ SiteFooter: () => null }));
vi.mock("@/components/compare/compare-selection", () => ({ CompareToggleButton: () => null, CompareBar: () => null }));
vi.mock("@/lib/ai/product-insight", async (load) => {
  const actual = await load<typeof import("@/lib/ai/product-insight")>();
  return { ...actual, getProductInsight: async (...args: Parameters<typeof actual.getProductInsight>) => {
    state.calls(args[0].id, args[1].id);
    const insight = actual.fallbackInsight(actual.buildProductFacts(args[0], args[1]));
    return actual.getProductInsight(args[0], args[1], {
      cache: { get: async (key) => { state.read(key); return state.mode === "cache" ? insight : null; }, upsert: async () => { state.write(); } },
      generate: async () => { state.generate(); return state.mode === "fallback" ? null : insight; },
    });
  } };
});
import { phones } from "@/data/phones";
import { scoreCatalogVariant } from "@/lib/scoring/catalog-score";
import { buildProductFacts } from "@/lib/ai/product-insight";
import { hashProductFacts } from "@/lib/ai/facts-hash";
import Page from "./page";
beforeEach(() => { state.product = structuredClone(phones[0]); state.calls.mockClear(); state.read.mockClear(); state.write.mockClear(); state.generate.mockClear(); });
const render = async (query: Record<string, string | string[]> = {}) => renderToStaticMarkup(await Page({ params: Promise.resolve({ slug: phones[0].slug }), searchParams: Promise.resolve(query) }));
describe("detail Score-to-AI delivery transition guard", () => {
  it.each(["cache", "generation", "fallback"])("binds non-first Variant AI facts/hash via %s", async (mode) => {
    state.mode = mode;
    const product = state.product as typeof phones[0], variant = product.variants[1];
    const hash = hashProductFacts(buildProductFacts(product, variant));
    await render({ viewVariant: variant.id });
    expect(state.calls).toHaveBeenCalledWith(product.id, variant.id);
    expect(state.read).toHaveBeenCalledWith({ productId: product.id, variantId: variant.id, factsHash: hash });
    expect(hash).not.toBe(hashProductFacts(buildProductFacts(product, product.variants[0])));
  });
  it.each(["foreign", "", ["a", "b"]])("rejects invalid viewing identity before AI IO: %s", async (viewVariant) => {
    const html = await render({ viewVariant });
    expect(html).toContain("所选规格无效");
    expect(state.calls).not.toHaveBeenCalled();
    expect(state.read).not.toHaveBeenCalled();
    expect(html).not.toContain("评分：0");
  });
  it("does not borrow first-Variant facts when selected Variant has no eligible quote", async () => {
    const product = state.product as typeof phones[0];
    product.variants[1].offers.forEach((offer) => { offer.source = "unknown"; });
    const html = await render({ viewVariant: product.variants[1].id });
    expect(html).toContain("暂无有效报价");
    expect(state.calls).not.toHaveBeenCalled();
  });
  it.each(["cache", "generation", "fallback"])("does not deliver rejected facts via %s", async (mode) => {
    state.mode = mode;
    const p = state.product as typeof phones[0]; p.variants[0].offers.forEach((o) => { o.price = 1.001; o.source = "verified_platform"; });
    expect(scoreCatalogVariant(p, p.variants[0].id).total).toBeNull();
    expect(buildProductFacts(p, p.variants[0]).valueScore).toBeNull();
    const html = await render();
    expect(html).toContain("当前评分事实不足或未通过资格检查，AI 购买建议暂不可用");
    expect(html).not.toContain("95/100"); expect(html).not.toContain("综合性价比较高");
    expect(state.calls).not.toHaveBeenCalled(); expect(state.read).not.toHaveBeenCalled();
    expect(state.generate).not.toHaveBeenCalled(); expect(state.write).not.toHaveBeenCalled();
    expect(html).not.toContain("0/100");
  });
  it.each(["cache", "generation", "fallback"])("preserves valid %s delivery and cache hash", async (mode) => {
    state.mode = mode; const p = state.product as typeof phones[0]; const facts = buildProductFacts(p, p.variants[0]), hash = hashProductFacts(facts);
    const html = await render();
    expect(html).toContain("AI 购买建议"); expect(html).toContain("以下建议基于演示数据生成");
    expect(state.calls).toHaveBeenCalledWith(p.id, p.variants[0].id);
    expect(state.read).toHaveBeenCalledTimes(1);
    expect(state.read).toHaveBeenCalledWith({ productId: p.id, variantId: p.variants[0].id, factsHash: hash });
    expect(state.generate).toHaveBeenCalledTimes(mode === "cache" ? 0 : 1);
    expect(state.write).toHaveBeenCalledTimes(mode === "generation" ? 1 : 0);
    expect(hashProductFacts(buildProductFacts(p, p.variants[0]))).toBe(hash);
  });
  it("does not borrow a healthy second Variant to authorize AI for the first", async () => {
    const p = state.product as typeof phones[0]; p.variants[0].productId = "foreign";
    expect(scoreCatalogVariant(p, p.variants[1].id).total).not.toBeNull();
    const html = await render(); expect(html).toContain("AI 购买建议暂不可用");
    expect(state.calls).not.toHaveBeenCalled();
  });
});
