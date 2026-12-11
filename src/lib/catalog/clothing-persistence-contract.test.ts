import { describe, expect, it } from "vitest";
import type { AttributeCatalogProduct, AttributeSchema } from "@/types/catalog-attributes";
import { validateAttributeSet } from "./attributes";
import { validateCatalogAttributes } from "./phone-attributes";
import { filterCatalogProductsForContext, resolveCategoryCapability, resolveSearchContext } from "@/lib/search/category-context";
import { phones } from "@/data/phones";

// Offline contract, not a runtime schema registration or a platform listing.
const schema: AttributeSchema = { categoryId: "clothing", version: 1, definitions: [
  { id: "clothing.style", label: "款号", scope: "product", kind: "string", required: true, comparison: "exact" },
  { id: "clothing.color", label: "颜色", scope: "variant", kind: "string", required: true, comparison: "exact" },
  { id: "clothing.size_system", label: "尺码体系", scope: "variant", kind: "enum", options: ["CN"], required: true, comparison: "exact" },
  { id: "clothing.size", label: "尺码", scope: "variant", kind: "enum", options: ["M", "L"], required: true, comparison: "exact" },
] };
const garment: AttributeCatalogProduct = {
  id: "offline-garment", slug: "offline-garment", brand: "PriceAI Fixture", name: "离线衬衫", categoryId: "clothing", description: "仅离线契约", image: "", displaySpecs: {}, attributeSchemaVersion: 1,
  attributes: { "clothing.style": { state: "known", kind: "string", value: "OWN-SHIRT-1" } },
  variants: [{ id: "offline-garment-cn-m-blue", productId: "offline-garment", attributes: {
    "clothing.color": { state: "known", kind: "string", value: "蓝色" }, "clothing.size_system": { state: "known", kind: "enum", value: "CN" }, "clothing.size": { state: "known", kind: "enum", value: "M" },
  }, offers: [] }],
};
describe("planned clothing persistence contract", () => {
  it("represents style/color/size with preserved identity and no phone placeholders", () => {
    expect(validateAttributeSet(schema, "product", garment.attributes).valid).toBe(true);
    expect(validateAttributeSet(schema, "variant", garment.variants[0].attributes).valid).toBe(true);
    expect(garment.variants[0].productId).toBe(garment.id);
    expect(garment.variants[0]).not.toHaveProperty("performance");
    expect(garment.variants[0]).not.toHaveProperty("storage");
  });
  it("requires an explicit size system and never accepts phone properties as clothing evidence", () => {
    const values = { ...garment.variants[0].attributes };
    delete values["clothing.size_system"];
    expect(validateAttributeSet(schema, "variant", values).valid).toBe(false);
    expect(validateAttributeSet(schema, "variant", { ...garment.variants[0].attributes, "phone.storage": { state: "known", kind: "quantity", amount: "256", unit: "GB" } }).valid).toBe(false);
  });
  it("remains planned with no matcher/Score/AI/Sync/live strategy or consumer results", () => {
    const category = resolveCategoryCapability("clothing");
    expect(category.status).toBe("planned");
    expect(category.config?.capabilities).toEqual({ variantEvidence: null, scorePolicy: null, aiFactsPolicy: null, catalogSyncPolicy: null, liveReferenceSearch: false, ranking: false });
    expect(validateCatalogAttributes("clothing", "variant", garment.variants[0].attributes).valid).toBe(false);
    const context = resolveSearchContext({ requestedCategory: "clothing", catalogMatches: phones });
    expect(context.matcher).toBeNull();
    expect(filterCatalogProductsForContext(phones, context)).toEqual([]);
  });
});
