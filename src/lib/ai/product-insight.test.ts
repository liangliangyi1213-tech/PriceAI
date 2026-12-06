import { describe, expect, it } from "vitest";

import { phones } from "@/data/phones";

import { buildProductFacts, fallbackInsight, getSafeOpenAIErrorDetails, parseProductInsight } from "./product-insight";
import { hashProductFacts } from "./facts-hash";

describe("AI product facts", () => {
  const facts = buildProductFacts(phones[0], phones[0].variants[0]);

  it("uses only domain facts", () => {
    expect(facts.lowestPrice).toBe(7599);
    expect(facts.valueScore).toBeGreaterThan(0);
    expect(facts.offers.map((offer) => offer.platform)).toEqual(["京东", "淘宝", "拼多多"]);
    expect(facts.provenance).toMatchObject({ status: "demonstration", demonstration: true });
    expect(facts.offers.every((offer) => offer.provenance.demonstration)).toBe(true);
  });

  it("excludes unknown offer facts from the AI fact payload", () => {
    const product = structuredClone(phones[0]);
    product.variants[0].offers = product.variants[0].offers.map((offer) => ({ ...offer, source: "unexpected" }));

    const unknownFacts = buildProductFacts(product, product.variants[0]);

    expect(unknownFacts.offers).toEqual([]);
    expect(unknownFacts.lowestPrice).toBeNull();
    expect(unknownFacts.valueScore).toBeNull();
    expect(unknownFacts.provenance).toMatchObject({ status: "unknown", demonstration: false });
  });

  it.each(["catalog", "platform_sync", "unexpected", "live_platform"]) (
    "does not admit numeric offer facts from %s into AI facts",
    (source) => {
      const product = structuredClone(phones[0]);
      product.variants[0].offers = [{ ...product.variants[0].offers[0], source }];

      const facts = buildProductFacts(product, product.variants[0]);

      expect(facts.offers).toEqual([]);
      expect(facts.lowestPrice).toBeNull();
    },
  );

  it("admits AI facts field by field instead of inventing missing values", () => {
    const product = structuredClone(phones[0]);
    product.variants[0].offers = [{
      ...product.variants[0].offers[0],
      source: "verified_platform",
      rating: Number.NaN,
      warranty: "信息未提供",
    }];

    const facts = buildProductFacts(product, product.variants[0]);

    expect(facts.offers).toEqual([expect.objectContaining({
      price: 7999,
      rating: null,
      sales: 12000,
      afterSales: null,
    })]);
  });

  it("changes the facts hash when readiness changes", () => {
    const baseline = buildProductFacts(phones[0], phones[0].variants[0]);
    const changedReadinessProduct = structuredClone(phones[0]);
    changedReadinessProduct.variants[0].offers[0].rating = Number.NaN;
    const changedReadiness = buildProductFacts(changedReadinessProduct, changedReadinessProduct.variants[0]);

    expect(hashProductFacts(changedReadiness)).not.toBe(hashProductFacts(baseline));
  });

  it("records the after-sales input as an algorithm basis rather than a platform fact", () => {
    expect(facts.scoreReadiness.algorithmBasis.afterSales).toEqual({
      value: 90,
      kind: "priceai_uniform_algorithm_baseline",
      isPlatformFact: false,
    });
    expect(facts.algorithmInputs.afterSales.isPlatformFact).toBe(false);
  });

  it("creates a deterministic fallback without invented product facts", () => {
    const insight = fallbackInsight(facts);

    expect(insight.pros).toContain("已识别当前最低价");
    expect(insight.buyingAdvice).toContain(`${facts.valueScore}/100`);
  });

  it("accepts only the expected structured insight shape", () => {
    const valid = {
      verdict: "适合比较当前报价后购买。",
      pros: ["已有多个报价"],
      cons: ["信息有限"],
      suitableFor: ["重视比价的用户"],
      notSuitableFor: ["需要实时促销信息的用户"],
      buyingAdvice: "确认规格后再下单。",
    };

    expect(parseProductInsight(valid)).toEqual(valid);
    expect(parseProductInsight({ ...valid, pros: "不是数组" })).toBeNull();
  });

  it("keeps only safe OpenAI error metadata for server logs", () => {
    const details = getSafeOpenAIErrorDetails({
      name: "AuthenticationError",
      status: 401,
      code: "invalid_api_key",
      message: "Invalid API key",
      requestID: "req_test",
      headers: { authorization: "secret" },
    });

    expect(details).toEqual({
      name: "AuthenticationError",
      status: 401,
      code: "invalid_api_key",
      message: "Invalid API key",
      requestId: "req_test",
    });
  });
});
