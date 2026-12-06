import { describe, expect, it } from "vitest";

import { isCatalogPerformanceReady } from "./readiness";

describe("Catalog score readiness", () => {
  it.each([0, 68, 100])("accepts finite Catalog algorithm performance %s in the supported range", (performance) => {
    expect(isCatalogPerformanceReady(performance)).toBe(true);
  });

  it.each([-1, 101, Number.NaN, Number.POSITIVE_INFINITY])("rejects non-finite or out-of-range performance %s", (performance) => {
    expect(isCatalogPerformanceReady(performance)).toBe(false);
  });
});
