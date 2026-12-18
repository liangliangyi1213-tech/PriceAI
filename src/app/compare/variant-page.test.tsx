import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { phones } from "@/data/phones";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/catalog/repository", () => ({ getProducts: async () => phones }));
vi.mock("@/components/layout/site-header", () => ({ SiteHeader: () => null }));
vi.mock("@/components/layout/site-footer", () => ({ SiteFooter: () => null }));
import Page from "./page";
describe("Compare URL-backed Variant forms", () => {
  it("returns to search with selected products and explicit Variant intact", async () => {
    const p = phones[0];
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ products: p.slug, [`variant.${p.slug}`]: p.variants[1].id }) }));
    expect(html).toContain(`/search?compare=${p.slug}&amp;variant.${p.slug}=${encodeURIComponent(p.variants[1].id)}`);
  });
  it("restores explicit URL choices, shows defaults, and preserves other choices in GET forms", async () => {
    const p = phones[0], other = phones[2];
    const params = { products: `${p.slug},${other.slug}`, [`variant.${p.slug}`]: p.variants[1].id };
    const render = async () => renderToStaticMarkup(await Page({ searchParams: Promise.resolve(params) }));
    const html = await render();
    expect(html).toContain("用户已选择规格"); expect(html).toContain("自动选择：目录首个规格");
    expect(html).toContain(`name="variant.${p.slug}"`); expect(html).toContain('method="get"');
    expect(html).toContain("更新比较规格"); expect(html).toContain("移除此商品");
    expect(await render()).toBe(html);
  });
  it("does not repair invalid or ambiguous URL selections", async () => {
    for (const id of ["foreign", ["a", "b"]]) {
      const p = phones[0]; const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ products: `${p.slug},${phones[2].slug}`, [`variant.${p.slug}`]: id }) }));
      expect(html).toContain("所选规格已失效"); expect(html).toContain("当前规格暂无合格 Catalog 报价");
    }
  });
});
