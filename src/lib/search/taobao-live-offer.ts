import type { LiveListingImage } from "@/lib/images/live-listing-image";
import type { PlatformIndicator } from "@/lib/platforms/types";

/** A public product-level Taobao listing, intentionally separate from persisted SKU Offers. */
export type LiveTaobaoProductOffer = {
  productId: string;
  variantId: null;
  itemId: string;
  title: string;
  image: LiveListingImage | null;
  merchant: string;
  /** Normal sale price; never inferred from a conditional promotion. */
  salePrice: number;
  /** Conditional price that may require activity, region, coupon, or subsidy eligibility. */
  promotionPrice: number | null;
  promotionTags: string[];
  providerIndicators: readonly PlatformIndicator[];
  productUrl: string | null;
  source: "live";
  /** Actual response observation time; absent for historical fixtures without it. */
  fetchedAt?: string;
};
