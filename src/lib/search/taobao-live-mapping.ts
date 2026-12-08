import "server-only";
import { selectLiveListingImage } from "@/lib/images/live-listing-image";
import { createTaobaoIndicators } from "@/lib/platforms/indicator-policy";
import type { TaobaoPhoneOfferResult } from "@/lib/platforms/taobao-adapter";
import type { Product } from "@/types/catalog";
import type { LiveTaobaoProductOffer } from "./taobao-live-offer";
import { safeTaobaoListingLink } from "./live-listing-link";

/** Shared mapping, without importing the production registry or environment. */
export function toLiveTaobaoProductOffer(product: Product, result: TaobaoPhoneOfferResult, fetchedAt: string): LiveTaobaoProductOffer | null {
  if (result.match.status !== "matched") return null;
  const offer = result.offer;
  const itemId = offer.itemId.trim();
  const title = offer.title.trim();
  const merchant = offer.shopTitle.trim();
  if (!itemId || !title || !Number.isFinite(offer.salePrice) || offer.salePrice <= 0) return null;
  const promotionPrice = offer.promotionPrice !== null && Number.isFinite(offer.promotionPrice) && offer.promotionPrice > 0 ? offer.promotionPrice : null;
  const promotionTags = [...new Set(offer.promotionTagList.map((tag) => tag.trim().slice(0, 40)).filter(Boolean))].slice(0, 5);
  return {
    productId: product.id, variantId: null, itemId, title,
    image: selectLiveListingImage({ platform: "taobao", externalProductId: itemId, confirmedProductName: product.name, candidates: [offer.pictUrl, offer.smallImages[0]] }),
    merchant, salePrice: offer.salePrice, promotionPrice, promotionTags,
    providerIndicators: createTaobaoIndicators(offer), productUrl: safeTaobaoListingLink(offer.clickUrl), source: "live", fetchedAt,
  };
}
