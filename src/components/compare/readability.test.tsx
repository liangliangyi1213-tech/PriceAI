import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { phones } from "@/data/phones";
import { CompareTable } from "./compare-table";
import { buildCompareProducts } from "@/lib/compare/compare-products";
import { SearchProductCard } from "@/components/search/search-product-card";
import { searchPhoneCatalog } from "@/lib/search/products";
import { CompareBar } from "./compare-selection";
vi.mock("next/navigation", () => ({ usePathname: () => "/search", useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams({ compare: phones[0].slug }) }));

describe("consumer wording and mobile Compare controls", () => {
  it("keeps recorded/demo semantics without developer terminology in product cards", () => {
    const html = renderToStaticMarkup(<SearchProductCard row={searchPhoneCatalog([phones[0]], { sort: "relevance" })[0]} />);
    expect(html).not.toMatch(/Catalog|平台标识/);
    expect(html).toContain("演示数据，非实时平台价格");
    expect(html).toContain("不代表平台售后承诺");
    expect(html).not.toMatch(/text-\[10px\]|text-\[11px\]/);
  });
  it("explains table scrolling while preserving its existing contained mechanism", () => {
    const html = renderToStaticMarkup(<CompareTable products={buildCompareProducts(phones, [phones[0].slug, phones[2].slug])} />);
    expect(html).toContain("左右滑动查看其他商品");
    expect(html).toContain("overflow-x-auto");
    expect(html).toContain("min-w-[44rem]");
    expect(html).not.toMatch(/平台标识|Catalog/);
  });
  it("gives selected-product removal an explicit touch target", () => {
    const html = renderToStaticMarkup(<CompareBar productOptions={[{ slug: phones[0].slug, name: phones[0].name }]} />);
    const removal = html.match(/<button[^>]+class="([^"]+)"[^>]*>iPhone 16 Pro/);
    expect(removal?.[1]).toContain("min-h-11");
    expect(removal?.[1]).toContain("min-w-11");
  });
});
