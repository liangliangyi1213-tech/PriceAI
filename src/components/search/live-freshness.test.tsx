import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { phones } from "@/data/phones";
import type { LivePinduoduoOffer } from "@/lib/search/pinduoduo-live-offer";
import { LivePinduoduoOffers } from "./live-pinduoduo-offers";
import { LiveSearchOffers } from "./live-search-offers";
import { LivePlatformOffers } from "./live-platform-offers";

describe("reference price conditions and state presentation", () => {
  it("shows normal and group prices separately without subtracting coupons", () => {
    const product = phones[0];
    const offer: LivePinduoduoOffer = { productId: product.id, variantId: null,
      productMatch: { status: "matched", evidenceSource: "title_only", productId: product.id },
      variantMatch: { status: "insufficient_evidence", evidenceSource: "title_only", variantId: null },
      goodsId: "fixture", title: "测试商品", image: null, merchant: "", merchantType: null,
      price: 6999, normalPrice: 7999, groupPrice: 6999, hasCoupon: true, couponAmount: 200,
      providerIndicators: [], source: "live", fetchedAt: "invalid", relevance: 1 };
    const html = renderToStaticMarkup(<LivePinduoduoOffers product={product} offers={[offer]}/>);
    expect(html).toContain("普通参考价"); expect(html).toContain("¥7,999");
    expect(html).toContain("拼团参考价"); expect(html).toContain("¥6,999");
    expect(html).toContain("需满足平台拼团条件"); expect(html).toContain("具体规格待确认");
    expect(html).toContain("抓取时间待确认"); expect(html).not.toContain("¥6,799");
  });
  it("does not render missing/invalid prices as zero or NaN", () => {
    const html = renderToStaticMarkup(<LivePlatformOffers ariaLabel="fixture" title="fixture" notice="fixture" listings={[{
      id: "fixture", title: "fixture", image: null, merchant: null, primaryPrice: NaN, secondaryPrice: -1,
      platformLabel: "测试", confirmedProductName: "测试", dataTypeLabel: "商品级参考价", specificationNote: "具体规格待确认",
    }]}/>);
    expect(html).toContain("参考价格待确认"); expect(html).toContain("抓取时间待确认");
    expect(html).not.toMatch(/NaN|¥0|¥-1/);
  });
  it("uses supplied states without guessing a timeout from an empty array", () => {
    const html = renderToStaticMarkup(<LiveSearchOffers product={phones[0]} pinduoduoOffers={[]} taobaoOffers={[]} attempted pinduoduoStatus="no_match" taobaoStatus="timeout"/>);
    expect(html).toContain("拼多多：暂无符合条件的商品"); expect(html).toContain("淘宝：请求超时");
    const unknown = renderToStaticMarkup(<LiveSearchOffers product={phones[0]} pinduoduoOffers={[]} taobaoOffers={[]} attempted/>);
    expect(unknown).not.toContain("请求超时");
  });
});
