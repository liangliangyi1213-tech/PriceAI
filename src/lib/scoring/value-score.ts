import { getLowestOffer } from "@/lib/pricing/offers";
import type { ProductVariant } from "@/types/catalog";

import { getScoreReadiness, getScoreReadyOffers } from "./readiness";
import { PRICEAI_AFTER_SALES_ALGORITHM_BASELINE, type VariantScore } from "./types";

export type { VariantScore } from "./types";

export function scoreVariant(variant: ProductVariant): VariantScore {
  const offer = getLowestOffer(getScoreReadyOffers(variant));
  const readiness = getScoreReadiness(variant, offer);
  if (!offer || readiness.status !== "ready" || offer.rating === null || offer.sales === null) {
    return { total: null, reason: "数据不足，暂不评分", readiness };
  }

  const price = Math.max(0, Math.min(100, 100 - (offer.price - 2000) / 80));
  const total = Math.round(
    price * 0.4
    + variant.performance * 0.25
    + offer.rating / 5 * 100 * 0.15
    + Math.min(100, Math.log10(offer.sales + 1) * 20) * 0.1
    + PRICEAI_AFTER_SALES_ALGORITHM_BASELINE * 0.1,
  );
  return {
    total,
    reason: total >= 80 ? "配置均衡，当前价格有竞争力。" : "综合表现可靠，建议结合预算选择。",
    readiness,
  };
}
