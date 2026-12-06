import { canUseOfferForScore, classifyOfferProvenance } from "@/lib/catalog/provenance";
import type { Offer, ProductVariant } from "@/types/catalog";

import { PRICEAI_AFTER_SALES_ALGORITHM_BASELINE, type ScoreMissingFact, type ScoreReadiness } from "./types";

const algorithmBasis = {
  afterSales: {
    value: PRICEAI_AFTER_SALES_ALGORITHM_BASELINE,
    kind: "priceai_uniform_algorithm_baseline" as const,
    isPlatformFact: false as const,
  },
} as const;

/** Catalog performance is an algorithm input, never a platform-verified fact. */
export function isCatalogPerformanceReady(performance: number): boolean {
  return Number.isFinite(performance) && performance >= 0 && performance <= 100;
}

export function getScoreReadyOffers(variant: ProductVariant): Offer[] {
  return variant.offers.filter(canUseOfferForScore);
}

export function getScoreReadiness(
  variant: ProductVariant,
  selectedOffer: Offer | undefined,
): ScoreReadiness {
  const missingFacts: ScoreMissingFact[] = [];
  if (!isCatalogPerformanceReady(variant.performance)) missingFacts.push("performance");
  if (!selectedOffer) missingFacts.push("price", "rating", "sales");

  return {
    status: missingFacts.length === 0 ? "ready" : "insufficient_data",
    demonstration: selectedOffer ? classifyOfferProvenance(selectedOffer).demonstration : false,
    missingFacts,
    algorithmBasis,
  };
}
