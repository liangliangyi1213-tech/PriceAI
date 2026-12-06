import type { OfferProvenanceKind, OfferProvenanceTrust } from "@/lib/catalog/provenance";
import type { ScoreReadiness } from "@/lib/scoring/types";

export type ProductInsight = {
  verdict: string;
  pros: string[];
  cons: string[];
  suitableFor: string[];
  notSuitableFor: string[];
  buyingAdvice: string;
};

export type ProductFacts = {
  productName: string;
  brand: string;
  valueScore: number | null;
  scoreReadiness: ScoreReadiness;
  algorithmInputs: {
    performance: number | null;
    performanceKind: "catalog_algorithm_input";
    afterSales: ScoreReadiness["algorithmBasis"]["afterSales"];
  };
  specs: Record<string, string>;
  variant: { storage: string; color: string; region: string; condition: string };
  provenance: {
    status: "demonstration" | "verified" | "recorded" | "live" | "mixed" | "unknown";
    demonstration: boolean;
    offerKinds: OfferProvenanceKind[];
  };
  offers: Array<{
    platform: string;
    price: number | null;
    rating: number | null;
    sales: number | null;
    afterSales: string | null;
    readiness: {
      price: boolean;
      rating: boolean;
      sales: boolean;
      afterSales: boolean;
    };
    provenance: {
      kind: OfferProvenanceKind;
      trust: OfferProvenanceTrust;
      demonstration: boolean;
    };
  }>;
  lowestPrice: number | null;
};
