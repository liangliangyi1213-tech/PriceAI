import type { LiveTaobaoProductOffer } from "@/lib/search/taobao-live-offer";
import { prepareLiveTaobaoOffers } from "@/lib/search/taobao-live-presentation";
import { platformIndicatorDisplayLabel } from "@/lib/platforms/indicator-policy";
import { safeTaobaoListingLink } from "@/lib/search/live-listing-link";

import { LivePlatformOffers, type LivePlatformListing } from "./live-platform-offers";

function listing(offer: LiveTaobaoProductOffer, confirmedProductName: string): LivePlatformListing {
  const indicatorLabels = offer.providerIndicators
    .map(platformIndicatorDisplayLabel)
    .filter((label): label is string => label !== null);
  return {
    id: offer.itemId,
    title: offer.title,
    image: offer.image,
    merchant: offer.merchant,
    primaryPrice: offer.salePrice,
    primaryPriceLabel: "常规参考价",
    metadataItems: indicatorLabels,
    fetchedAt: offer.fetchedAt,
    ...(offer.promotionPrice !== null ? {
      secondaryPrice: offer.promotionPrice,
      secondaryPriceLabel: "优惠后（条件优惠价）",
      conditionNote: "需满足活动/地区/领券等条件",
    } : {}),
    tags: offer.promotionTags,
    href: safeTaobaoListingLink(offer.productUrl),
    actionLabel: "前往淘宝查看",
    platformLabel: "淘宝",
    confirmedProductName,
    dataTypeLabel: "商品级参考价",
    specificationNote: "商品级参考，具体规格待确认。具体规格未确认，不参与同规格最低价、价格筛选、排序或 PriceAI 评分。",
  };
}

export function LiveTaobaoOffers({ offers, productName }: { offers: readonly LiveTaobaoProductOffer[]; productName: string }) {
  const preparedOffers = prepareLiveTaobaoOffers(offers);
  const remainingCount = Math.max(0, preparedOffers.length - 3);
  return <LivePlatformOffers
    ariaLabel="实时淘宝报价"
    collapseLabel="收起淘宝报价"
    defaultVisibleCount={3}
    expandLabel={`查看其余 ${remainingCount} 条淘宝报价`}
    listings={preparedOffers.map((offer) => listing(offer, productName))}
    notice="淘宝实时商品为商品级结果，未确认具体规格，暂未计入 PriceAI 评分或最低价。"
    title="实时淘宝报价"
  />;
}
