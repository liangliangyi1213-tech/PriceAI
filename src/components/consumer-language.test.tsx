import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { phones } from "@/data/phones";
import { buildCompareProducts } from "@/lib/compare/compare-products";
import { Capabilities } from "./home/capabilities";
import { CompareTable } from "./compare/compare-table";

describe("consumer-facing Chinese labels", () => {
  it("explains platform comparison without exposing Offer terminology", () => {
    const html = renderToStaticMarkup(<Capabilities />);
    expect(html).toContain("比较不同平台的报价");
    expect(html).not.toContain("Offer");
  });
  it("labels real comparison metrics in Chinese without changing their values", () => {
    const products = buildCompareProducts(phones, ["apple-iphone-16-pro", "huawei-mate-70-pro"]);
    const html = renderToStaticMarkup(<CompareTable products={products} />);
    expect(html).toContain("平台评分");
    expect(html).toContain("销量");
    expect(html).toContain("可用报价数量");
    expect(html).toContain("PriceAI 评分");
    expect(html).toContain("当前比较规格");
    expect(html).toContain("价格数据类型");
    expect(html).toContain("评分说明");
    expect(html).toContain("演示数据，非实时平台价格");
    expect(html).toContain("评分包含演示 Catalog 报价，仅供参考，不代表实时购买结论。");
    expect(html).toContain("¥7,599");
    expect(html).not.toMatch(/Rating|Sales|Offer|CPU/);
  });

  it("renders an unavailable score as data-insufficient rather than zero", () => {
    const unavailable = structuredClone(phones[0]);
    unavailable.id = "unavailable-score";
    unavailable.slug = "unavailable-score";
    unavailable.variants[0].offers = unavailable.variants[0].offers.map((offer) => ({ ...offer, source: "platform_sync" }));
    const products = buildCompareProducts([phones[0], unavailable], [phones[0].slug, unavailable.slug]);
    const html = renderToStaticMarkup(<CompareTable products={products} />);

    expect(html).toContain("数据不足，暂不评分");
    expect(html).not.toContain(">0</span>");
  });
});
