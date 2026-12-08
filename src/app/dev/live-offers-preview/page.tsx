import { notFound } from "next/navigation";
import { LiveSearchOffers } from "@/components/search/live-search-offers";
import { phones } from "@/data/phones";
import type { LivePinduoduoOffer } from "@/lib/search/pinduoduo-live-offer";
import type { LiveTaobaoProductOffer } from "@/lib/search/taobao-live-offer";

export const dynamic = "force-dynamic";
export const metadata = { title: "PriceAI 报价卡测试预览", robots: { index: false, follow: false } };

/** Isolated visual fixtures: never read repositories or invoke platform services. */
export default function Preview() {
  if (process.env.NODE_ENV !== "development") notFound();
  const product = phones.find((item) => item.slug === "apple-iphone-16-pro")!;
  const pdd: LivePinduoduoOffer = {
    productId: product.id, variantId: null,
    productMatch: { status: "matched", evidenceSource: "title_only", productId: product.id },
    variantMatch: { status: "insufficient_evidence", evidenceSource: "title_only", variantId: null },
    goodsId: "preview-pdd", title: "测试商品：iPhone 16 Pro 商品级参考，长标题用于检查中文换行与价格区可读性",
    image: null, merchant: "测试店铺", merchantType: null, hasCoupon: true,
    couponAmount: 200, couponMinOrderAmount: 1000,
    providerIndicators: [
      { kind: "pdd_realtime_sales_tip", displayText: "近2小时已拼100+件", usage: "display_only" },
      { kind: "pdd_sales_tip", displayText: "已拼1.2万+", usage: "display_only" },
    ],
    price: 6999, groupPrice: 6999, normalPrice: 7999, source: "live",
    fetchedAt: "2026-12-08T01:02:03.000Z", relevance: 1,
  };
  const taobao: LiveTaobaoProductOffer = {
    productId: product.id, variantId: null, itemId: "preview-taobao",
    title: "测试商品：iPhone 16 Pro 参考报价，领券与地区活动条件请以平台说明为准",
    image: null, merchant: "", salePrice: 7999, promotionPrice: 7599,
    promotionTags: ["地区活动", "需领券", "优惠条件待核对"],
    providerIndicators: [
      { kind: "taobao_annual_volume", displayText: "1万+", period: "annual", usage: "display_only" },
      { kind: "taobao_affiliate_promotion_30d", value: 12500, period: "last_30_days", usage: "display_only" },
    ],
    productUrl: "https://s.click.taobao.com/preview-fixture", source: "live", fetchedAt: "2026-12-08T01:02:03.000Z",
  };
  return <main className="mx-auto min-w-0 max-w-6xl space-y-4 px-4 py-6">
    <h1 className="text-xl font-bold">报价卡测试预览</h1>
    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6">测试数据，非真实平台报价。仅用于布局验收；不调用平台 API、数据库或远程图片。固定时间为测试样本。外链仅检查按钮呈现，请勿访问测试目标。</p>
    <LiveSearchOffers attempted product={product} pinduoduoOffers={[
      pdd,
      { ...pdd, goodsId: "preview-pdd-missing", title: "测试商品：无店铺、无时间、无优惠、无外链", merchant: "", fetchedAt: "", hasCoupon: false, couponAmount: undefined, couponMinOrderAmount: undefined, groupPrice: undefined, providerIndicators: [] },
      ...Array.from({ length: 4 }, (_, index) => ({ ...pdd, goodsId: `preview-pdd-extra-${index}`, title: `测试商品：独立平台商品 ${index + 3}` })),
    ]} taobaoOffers={[
      taobao,
      { ...taobao, itemId: "preview-taobao-missing", title: "测试商品：缺少时间与链接", merchant: "测试店铺 B", productUrl: null, fetchedAt: undefined, promotionPrice: null },
      { ...taobao, itemId: "preview-taobao-invalid", title: "测试商品：无效时间与非许可链接", merchant: "测试店铺 C", productUrl: "https://invalid.example/preview", fetchedAt: "invalid" },
      { ...taobao, itemId: "preview-taobao-extra", title: "测试商品：展开后显示的第四条报价", merchant: "测试店铺 D", productUrl: null },
    ]}/>
    <LiveSearchOffers attempted product={product} pinduoduoOffers={[]} taobaoOffers={[]} pinduoduoStatus="no_match" taobaoStatus="timeout"/>
  </main>;
}
