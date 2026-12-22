import { describe, expect, it } from "vitest";
import { phones } from "@/data/phones";
import { updateCompareContext } from "./query";
import { resolveCatalogVariant } from "./variant-context";
import { buildCompareProducts } from "./compare-products";

describe("detail viewing and explicit Compare context", () => {
  it("adds the viewing Variant and preserves another selected product", () => {
    const a = phones[0], b = phones[2];
    const current = new URLSearchParams({ compare: b.slug, [`variant.${b.slug}`]: b.variants[1].id, viewVariant: a.variants[1].id });
    const next = updateCompareContext(current, [b.slug, a.slug], { slug: a.slug, id: a.variants[1].id });
    expect(next.get(`variant.${a.slug}`)).toBe(a.variants[1].id);
    expect(next.get(`variant.${b.slug}`)).toBe(b.variants[1].id);
    expect(next.get("viewVariant")).toBe(a.variants[1].id);
    expect(current.has(`variant.${a.slug}`)).toBe(false);
  });
  it("viewing another Variant alone does not overwrite explicit Compare choice", () => {
    const a = phones[0];
    const current = new URLSearchParams({ compare: a.slug, [`variant.${a.slug}`]: a.variants[0].id, viewVariant: a.variants[1].id });
    expect(updateCompareContext(current, [a.slug]).get(`variant.${a.slug}`)).toBe(a.variants[0].id);
    expect(updateCompareContext(current, []).has(`variant.${a.slug}`)).toBe(false);
  });
  it("uses the same unique ownership rule as Compare", () => {
    const a = phones[0], b = phones[2];
    expect(resolveCatalogVariant(a, b.variants[0].id)).toBeUndefined();
    expect(resolveCatalogVariant({ ...a, variants: [a.variants[0], a.variants[0]] }, a.variants[0].id)).toBeUndefined();
    expect(buildCompareProducts([a], [a.slug], { [a.slug]: a.variants[1].id })[0].selectedVariantId).toBe(resolveCatalogVariant(a, a.variants[1].id)?.id);
  });
});
