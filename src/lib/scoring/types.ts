export const PRICEAI_AFTER_SALES_ALGORITHM_BASELINE = 90;

export type ScoreMissingFact = "performance" | "price" | "rating" | "sales";

export type ScoreReadiness = Readonly<{
  status: "ready" | "insufficient_data";
  demonstration: boolean;
  missingFacts: readonly ScoreMissingFact[];
  algorithmBasis: Readonly<{
    afterSales: Readonly<{
      value: typeof PRICEAI_AFTER_SALES_ALGORITHM_BASELINE;
      kind: "priceai_uniform_algorithm_baseline";
      isPlatformFact: false;
    }>;
  }>;
}>;

export type VariantScore = Readonly<{
  total: number | null;
  reason: string;
  readiness: ScoreReadiness;
}>;
