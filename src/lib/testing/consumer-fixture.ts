import { phones } from "@/data/phones";
import { isOfflinePreview } from "./offline-preview";
import type { LivePinduoduoOffer } from "@/lib/search/pinduoduo-live-offer";

export function boundaryPreview() {
  return isOfflinePreview() && process.env.PRICEAI_OFFLINE_BOUNDARIES === "1";
}

/** Synthetic product-only cards; never persisted Catalog Offers or SKU proof. */
export function boundaryReferences(): Map<string, LivePinduoduoOffer[]> {
  if (!boundaryPreview()) return new Map();
  const productId = phones[0].id;
  return new Map([[productId, Array.from({ length: 6 }, (_, i): LivePinduoduoOffer => ({
    productId, variantId: null, productMatch: { status: "matched", evidenceSource: "title_only", productId },
    variantMatch: { status: "insufficient_evidence", evidenceSource: "none", variantId: null },
    goodsId: `synthetic-reference-${i}`, title: `合成测试参考报价 ${i + 1} iPhone 16 Pro`,
    image: null, merchant: "合成测试店铺", merchantType: null, hasCoupon: false,
    providerIndicators: [], price: 100 + i, normalPrice: 100 + i, groupPrice: 50 + i,
    source: "live", fetchedAt: "2026-01-01T00:00:00Z", relevance: 500,
  }))]]);
}

/** Synthetic demonstration inputs; never a platform capability or authorization proof. */
export function consumerFixture() {
  const products = structuredClone([phones[0], phones[2]]);
  products.forEach((product) => { product.image = ""; });
  products[0].variants[1].offers.forEach((offer) => { offer.price = 6500; offer.source = "mock"; offer.url = "#"; });
  products[0].variants.push({ ...structuredClone(products[0].variants[1]), id: "offline-unpriced-variant", offers: [] });
  products[1].variants.forEach((variant) => variant.offers.forEach((offer) => { offer.source = "platform_sync"; offer.url = "#"; }));
  if (boundaryPreview()) products.push(...structuredClone([phones[1], phones[3], phones[4]]).map(p => ({ ...p, image: "" })));
  return products;
}
