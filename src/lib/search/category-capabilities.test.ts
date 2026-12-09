import { describe, expect, it } from "vitest";
import { resolveCategoryCapability, searchCategoryRegistry, searchCategoryIds, resolveSearchContext } from "./category-context";
import { rankingCategories } from "@/lib/ranking/categories";

describe("unified category capabilities", () => {
  it("retains existing phone policy identities without granting platform authorization", () => {
    const result = resolveCategoryCapability("phones");
    expect(result.status).toBe("supported");
    expect(result.config?.matcher).toBe("phone");
    expect(result.config?.capabilities).toEqual({ variantEvidence: "phone", scorePolicy: "phone_v1", aiFactsPolicy: "catalog_facts", catalogSyncPolicy: "phone_trust_gate", liveReferenceSearch: true, ranking: true });
  });
  it.each(["clothing", "beauty", "appliances", "household", "food", "computers", "headphones"])("keeps %s planned and isolated", (id) => {
    const result = resolveCategoryCapability(id);
    expect(result.status).toBe("planned");
    expect(result.config?.matcher).toBeNull();
    expect(result.config?.capabilities).toEqual({ variantEvidence: null, scorePolicy: null, aiFactsPolicy: null, catalogSyncPolicy: null, liveReferenceSearch: false, ranking: false });
    expect(Object.values(result.config!.facets).every((value) => value === false)).toBe(true);
  });
  it.each(["unknown", "phone", "__proto__", "constructor", "", null, undefined])("explicitly rejects unknown identity %s", (id) => {
    expect(resolveCategoryCapability(id)).toEqual({ status: "unsupported", config: null });
  });
  it("keeps all as an unprivileged aggregate and normalizes existing explicit IDs", () => {
    expect(resolveCategoryCapability("all").status).toBe("aggregate");
    expect(resolveCategoryCapability(" PHONES ").status).toBe("supported");
    expect(searchCategoryRegistry.all.matcher).toBeNull();
  });
  it("derives ranking availability from the same registry, preserving current routes and labels", () => {
    expect(rankingCategories.map((entry) => entry.id)).toEqual(["phones", "computers", "headphones", "appliances"]);
    for (const entry of rankingCategories) {
      const config = searchCategoryRegistry[entry.id];
      expect(entry.status === "available").toBe(config.capabilities.ranking);
      expect(entry.href).toBe(config.capabilities.ranking ? "/rankings/phones" : null);
    }
    expect(new Set(searchCategoryIds).size).toBe(searchCategoryIds.length);
    expect(Object.keys(searchCategoryRegistry)).toEqual([...searchCategoryIds]);
  });
  it.each([["口红美妆", "beauty"], ["日用品", "household"], ["食品", "food"]])("recognizes %s without enabling phone policies", (query, id) => {
    expect(resolveSearchContext({ query, catalogMatches: [] })).toMatchObject({ id, matcher: null, status: "planned" });
  });
});
