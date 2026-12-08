import type { LiveTaobaoProductOffer } from "./taobao-live-offer";

function informationScore(offer: LiveTaobaoProductOffer): number {
  return (offer.image ? 2 : 0)
    + (offer.merchant.trim() ? 1 : 0)
    + (offer.productUrl ? 2 : 0)
    + (offer.promotionPrice !== null ? 1 : 0)
    + (offer.promotionTags.length ? 1 : 0);
}

function preferredOffer(left: LiveTaobaoProductOffer, right: LiveTaobaoProductOffer): LiveTaobaoProductOffer {
  const scoreDifference = informationScore(right) - informationScore(left);
  if (scoreDifference !== 0) return scoreDifference > 0 ? right : left;
  return right.salePrice < left.salePrice ? right : left;
}

/**
 * Prepares strictly-matched listings; only equal platform item IDs are duplicates.
 * This does not alter product matching, catalog prices, variants, or scoring.
 */
export function prepareLiveTaobaoOffers(
  offers: readonly LiveTaobaoProductOffer[],
): LiveTaobaoProductOffer[] {
  const byItemId = new Map<string, LiveTaobaoProductOffer>();
  for (const offer of offers) {
    const existing = byItemId.get(offer.itemId);
    byItemId.set(offer.itemId, existing ? preferredOffer(existing, offer) : offer);
  }

  return [...byItemId.values()].sort((left, right) => (
    informationScore(right) - informationScore(left)
    || left.salePrice - right.salePrice
    || left.itemId.localeCompare(right.itemId)
  ));
}
