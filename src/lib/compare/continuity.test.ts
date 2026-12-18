import { describe, expect, it } from "vitest";
import { phones } from "@/data/phones";
import { appendCompareVariants, compareVariantContext, parseCompareQuery } from "./query";
import { parseProductSearchQuery } from "@/lib/search/query";
import { searchHref } from "@/components/search/presentation";
import { buildCompareProducts } from "./compare-products";

describe("search/Compare URL continuity", () => {
  it("retains an explicit choice through search, sorting, adding and returning", () => {
    const a = phones[0], b = phones[2];
    const params = { compare: a.slug, [`variant.${a.slug}`]: a.variants[1].id, q: "小米" };
    const search = parseProductSearchQuery(params);
    const sorted = new URL(searchHref(search, [a.slug], { sort: "price_asc" }), "https://fixture.test");
    expect(sorted.searchParams.get(`variant.${a.slug}`)).toBe(a.variants[1].id);
    const selected = parseCompareQuery([a.slug, b.slug, a.slug]);
    const destination = new URLSearchParams({ products: selected.join(",") });
    appendCompareVariants(destination, selected, search.compareVariants);
    const rows = buildCompareProducts(phones, selected, compareVariantContext(selected, Object.fromEntries(destination)));
    expect(rows.map((row) => row.slug)).toEqual([a.slug, b.slug]);
    expect(rows[0].selectedVariantId).toBe(a.variants[1].id);
    expect(rows[0].selectionSource).toBe("explicit");
    expect(rows[1].selectionSource).toBe("automatic");
    const removed = new URLSearchParams();
    appendCompareVariants(removed, [b.slug], search.compareVariants);
    expect(removed.has(`variant.${a.slug}`)).toBe(false);
  });
  it.each(["foreign", "", ["one", "two"]])("keeps invalid Variant selection fail-closed: %s", (value) => {
    const a = phones[0];
    const query = parseProductSearchQuery({ compare: a.slug, [`variant.${a.slug}`]: value });
    const rows = buildCompareProducts(phones, [a.slug], query.compareVariants);
    expect(rows[0].selectedVariantId).toBeNull();
    expect(rows[0].lowestPrice).toBeNull();
  });
  it("does not turn a cross-product Variant into a valid price", () => {
    const a = phones[0], b = phones[2];
    const context = compareVariantContext([a.slug], { [`variant.${a.slug}`]: b.variants[0].id });
    expect(buildCompareProducts(phones, [a.slug], context)[0].lowestPrice).toBeNull();
  });
});
