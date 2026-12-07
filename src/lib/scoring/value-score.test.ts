import { describe, expect, it } from "vitest";

import { phones } from "@/data/phones";

import { scoreVariant } from "./value-score";

describe("scoreVariant provenance readiness", () => {
  it("keeps the existing explicitly labelled demonstration score available", () => {
    expect(scoreVariant(phones[0].variants[0]).total).toBe(68);
  });

  it("fails closed instead of turning an unknown Offer into a zero score", () => {
    const variant = structuredClone(phones[0].variants[0]);
    variant.offers = variant.offers.map((offer) => ({ ...offer, source: "unexpected" }));

    expect(scoreVariant(variant)).toMatchObject({
      total: null,
      reason: "数据不足，暂不评分",
      readiness: { status: "insufficient_data", missingFacts: ["price", "rating", "sales"] },
    });
  });

  it("allows a verified platform Offer only while every scoring fact is ready", () => {
    const variant = structuredClone(phones[0].variants[0]);
    variant.offers = [{ ...variant.offers[0], source: "verified_platform" }];
    expect(scoreVariant(variant).total).not.toBeNull();

    variant.offers[0].rating = Number.NaN;
    expect(scoreVariant(variant).total).toBeNull();
  });

  it.each(["rating", "sales"] as const)("returns an explicit no-score state when verified %s is absent", (fact) => {
    const variant = structuredClone(phones[0].variants[0]);
    variant.offers = [{ ...variant.offers[0], source: "verified_platform", [fact]: null }];

    expect(scoreVariant(variant)).toMatchObject({
      total: null,
      reason: "数据不足，暂不评分",
      readiness: { status: "insufficient_data" },
    });
  });

  it("does not grant platform_sync an implicit scoring identity", () => {
    const variant = structuredClone(phones[0].variants[0]);
    variant.offers = [{ ...variant.offers[0], source: "platform_sync" }];

    expect(scoreVariant(variant).total).toBeNull();
  });

  it.each(["catalog", "platform_sync", "unexpected", "live_platform"]) (
    "does not allow source=%s to score merely because the numeric fields are present",
    (source) => {
      const variant = structuredClone(phones[0].variants[0]);
      variant.offers = [{ ...variant.offers[0], source }];

      expect(scoreVariant(variant).total).toBeNull();
    },
  );

  it("returns an explicit insufficient-data readiness result when performance is not a valid Catalog algorithm input", () => {
    const variant = structuredClone(phones[0].variants[0]);
    variant.performance = Number.POSITIVE_INFINITY;

    expect(scoreVariant(variant)).toMatchObject({
      total: null,
      readiness: {
        status: "insufficient_data",
        missingFacts: ["performance"],
        algorithmBasis: {
          afterSales: {
            value: 90,
            isPlatformFact: false,
          },
        },
      },
    });
  });

  it("marks a demonstration score as demonstration while keeping the fixed after-sales value as an algorithm basis", () => {
    expect(scoreVariant(phones[0].variants[0]).readiness).toMatchObject({
      status: "ready",
      demonstration: true,
      algorithmBasis: {
        afterSales: {
          value: 90,
          isPlatformFact: false,
        },
      },
    });
  });
});
