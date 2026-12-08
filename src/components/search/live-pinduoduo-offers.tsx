import { livePinduoduoOfferFacts } from "@/components/search/presentation";
import { canParticipateInComparablePrice } from "@/lib/matching/evidence";
import type { LivePinduoduoOffer } from "@/lib/search/pinduoduo-live-offer";
import type { Product } from "@/types/catalog";
import { LivePlatformOffers, type LivePlatformListing } from "./live-platform-offers";
import { specificationSummary } from "./specification-summary";

export function LivePinduoduoOffers({ offers, product }: { offers: readonly LivePinduoduoOffer[]; product: Product }) {
  const listings: LivePlatformListing[] = offers.map((offer, index) => {
    const facts = livePinduoduoOfferFacts(offer);
    const variant = offer.productId === product.id && offer.variantId
      ? product.variants.find((candidate) => candidate.id === offer.variantId)
      : undefined;
    const comparable = Boolean(variant && canParticipateInComparablePrice(offer, variant.id));
    const valid = (value: number | undefined) => typeof value === "number" && Number.isFinite(value) && value > 0;
    const normalPrice = valid(offer.normalPrice) ? offer.normalPrice! : undefined;
    const groupPrice = valid(offer.groupPrice) ? offer.groupPrice! : undefined;
    return {
      id: `${offer.goodsId}-${index}`,
      title: offer.title,
      image: facts.image,
      merchant: offer.merchant.trim() || null,
      // Never relabel a known group price as an unconditional ordinary price.
      primaryPrice: normalPrice ?? (groupPrice === undefined && valid(offer.price) ? offer.price : null),
      primaryPriceLabel: comparable ? "同规格实时价格" : "普通参考价",
      ...(groupPrice !== undefined ? {
        secondaryPrice: groupPrice,
        secondaryPriceLabel: "拼团参考价（需满足平台拼团条件）",
        conditionNote: "需满足平台拼团条件；具体规格及最终价格以平台为准",
      } : {}),
      metadataItems: facts.indicatorLabels,
      fetchedAt: offer.fetchedAt,
      tags: facts.couponLabels,
      platformLabel: "拼多多",
      confirmedProductName: product.name,
      dataTypeLabel: comparable ? "同规格实时报价" : "商品级参考价",
      specificationNote: comparable
        ? `商品规格：${specificationSummary(product.category, variant)}`
        : "商品级参考，具体规格待确认。具体规格未确认，不参与同规格最低价、价格筛选、排序或 PriceAI 评分。",
    };
  });
  return <LivePlatformOffers ariaLabel="实时拼多多报价" defaultVisibleCount={3} expandLabel={`查看其余 ${Math.max(0, listings.length - 3)} 条拼多多报价`} collapseLabel="收起拼多多报价" listings={listings} notice="只有明确绑定当前商品规格的实时价才可参与同规格可比最低价；所有实时报价均不计入 PriceAI 评分。" title="实时拼多多报价" />;
}
