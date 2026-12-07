import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { phones } from "@/data/phones";
import { fallbackInsight, buildProductFacts } from "@/lib/ai/product-insight";
import { scoreVariant } from "@/lib/scoring/value-score";
import { ProductDecisionHero } from "./product-decision-hero";
import { ProductInsightPanel } from "./product-insight-panel";
import { ProductSpecifications } from "./product-specifications";
import { PlatformOffers } from "./platform-offers";

const product = phones[0];
const variant = product.variants[0];

describe("product detail decision center", () => {
  it("puts the current buying decision in the hero without inventing a purchase link", () => {
    const html = renderToStaticMarkup(<ProductDecisionHero product={product} score={scoreVariant(variant).total} variant={variant} />);
    expect(html).toMatch(/Apple[\s\S]*iPhone 16 Pro[\s\S]*256GB[\s\S]*¥7,599[\s\S]*购买参考[\s\S]*第二低报价低 ¥200[\s\S]*PriceAI 评分：68[\s\S]*表现一般[\s\S]*演示数据中最低报价[\s\S]*拼多多/);
    expect(html).toContain("评分包含演示 Catalog 报价，仅供参考，不代表实时购买结论。");
    expect(html).toContain('href="#platform-offers"');
    expect(html).not.toContain("立即购买");
  });

  it("allows a long unbroken product name to wrap inside a narrow card", () => {
    const longName = "VeryLongProductModelNameWithoutAnyNaturalBreakPoint1234567890";
    const html = renderToStaticMarkup(<ProductDecisionHero product={{ ...product, name: longName }} score={68} variant={variant} />);
    expect(html).toContain(longName);
    expect(html).toContain("[overflow-wrap:anywhere]");
  });

  it("does not present an unknown offer as the detail-page lowest comparable price", () => {
    const withUnknown = {
      ...variant,
      offers: [
        ...variant.offers,
        {
          ...variant.offers[0],
          id: "unknown-cheapest",
          platform: "来源待确认",
          price: 1,
          source: "unrecognized-source",
        },
      ],
    };
    const html = renderToStaticMarkup(<ProductDecisionHero product={product} score={scoreVariant(withUnknown).total} variant={withUnknown} />);

    expect(html).toContain("当前已收录最低价");
    expect(html).toContain("¥7,599");
    expect(html).not.toContain("¥1</p>");
    expect(html).not.toContain("来源待确认 · ¥1");
  });

  it("renders an explicit no-score state when the score readiness gate rejects every offer", () => {
    const unavailableScoreVariant = {
      ...variant,
      offers: variant.offers.map((offer) => ({ ...offer, source: "platform_sync" })),
    };
    const score = scoreVariant(unavailableScoreVariant);
    const html = renderToStaticMarkup(<ProductDecisionHero product={product} score={score.total} variant={unavailableScoreVariant} />);

    expect(score.total).toBeNull();
    expect(html).toContain("数据不足，暂不评分");
    expect(html).toContain("售后项使用 PriceAI 统一算法基准，不代表平台售后承诺。");
  });

  it("shows only reliable offer links and keeps existing offer facts", () => {
    const html = renderToStaticMarkup(<PlatformOffers offers={variant.offers} />);
    expect(html).toMatch(/Catalog 已收录报价[\s\S]*拼多多[\s\S]*已收录最低[\s\S]*¥7,599/);
    expect(html).toContain("平台评分 4.6");
    expect(html).toContain("销量 41,000");
    expect((html.match(/演示数据，非实时平台价格/g) ?? []).length).toBe(3);
    expect(html).not.toContain("去购买");
    const linked = renderToStaticMarkup(<PlatformOffers offers={[{ ...variant.offers[0], url: "https://example.com/item" }]} />);
    expect(linked).toContain("去购买");
    expect(linked).toContain('aria-label="前往京东购买（新标签页）"');
    expect(linked).toContain('target="_blank"');
    expect(linked).toContain('rel="noopener noreferrer"');
    expect(renderToStaticMarkup(<PlatformOffers offers={[{ ...variant.offers[0], url: "https://" }]} />)).not.toContain("去购买");
  });

  it("uses neutral missing-fact states instead of fabricated zeroes or placeholders", () => {
    const html = renderToStaticMarkup(<PlatformOffers offers={[{
      ...variant.offers[0], rating: null, sales: null, shipping: null, warranty: null,
    }]} />);

    expect(html).toContain("暂无可靠评分数据");
    expect(html).toContain("暂无可靠销量数据");
    expect(html).toContain("配送信息待确认");
    expect(html).toContain("售后信息待确认");
    expect(html).not.toContain("信息未提供");
  });

  it("does not mark an unknown offer as the lowest comparable Catalog quote", () => {
    const unknown = {
      ...variant.offers[0],
      id: "unknown-cheapest",
      platform: "来源待确认",
      price: 1,
      source: "unrecognized-source",
    };
    const html = renderToStaticMarkup(<PlatformOffers offers={[unknown, ...variant.offers]} />);

    expect(html).toMatch(/来源待确认[\s\S]*来源未确认的 Catalog 记录/);
    expect(html).not.toMatch(/来源待确认[\s\S]{0,300}已收录最低/);
    expect(html).toMatch(/拼多多[\s\S]{0,300}已收录最低/);
  });

  it("uses existing AI fields and category-neutral product specs", () => {
    const insight = fallbackInsight(buildProductFacts(product, variant));
    const ai = renderToStaticMarkup(<ProductInsightPanel insight={insight} usesDemonstrationData />);
    expect(ai).toMatch(/AI 购买建议[\s\S]*一句话购买结论[\s\S]*主要优点[\s\S]*需要注意[\s\S]*适合谁[\s\S]*不太适合谁[\s\S]*购买建议/);
    expect(ai).toContain("以下建议基于演示数据生成，仅用于功能展示，不代表当前平台实时价格、销量、评分或在售状态。");
    expect(ai).toContain("演示数据中的一句话购买结论");
    expect(renderToStaticMarkup(<ProductInsightPanel insight={insight} />)).not.toContain("基于演示数据生成");
    const specs = renderToStaticMarkup(<ProductSpecifications specs={{ 材质: "纯棉", 尺码: "L" }} />);
    expect(specs).toMatch(/商品规格[\s\S]*材质[\s\S]*纯棉[\s\S]*尺码[\s\S]*L/);
    expect(renderToStaticMarkup(<ProductSpecifications specs={{}} />)).toContain("暂无商品规格数据");
  });
});
