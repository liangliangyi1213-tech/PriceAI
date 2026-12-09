import { describe, expect, it } from "vitest";
import { compareAttributeValues, validateAttributeSet } from "./attributes";
import { phoneAttributeSchema, validateCatalogAttributes } from "./phone-attributes";
import type { AttributeSchema, AttributeValue } from "@/types/catalog-attributes";

// Offline definition only; it does not register or enable a food strategy.
const food: AttributeSchema = {
  categoryId: "food", version: 1,
  definitions: [
    { id: "food.recipe", label: "配方", scope: "product", required: true, kind: "string", comparison: "exact" },
    { id: "food.net_mass", label: "净含量", scope: "variant", required: true, kind: "quantity", units: ["g", "kg", "mg"], comparison: "equivalent_quantity" },
    { id: "food.organic", label: "有机标识", scope: "product", required: false, kind: "boolean", comparison: "display_only" },
    { id: "food.count", label: "包装件数", scope: "variant", required: false, kind: "number", min: 1, max: 100, comparison: "exact" },
    { id: "food.flavour", label: "口味", scope: "variant", required: false, kind: "enum", options: ["原味", "可可"], comparison: "exact" },
  ],
};
const quantity = (amount: string, unit: "g" | "kg" | "mg" | "mL" | "GB" | "TB"): AttributeValue => ({ state: "known", kind: "quantity", amount, unit });
const mass = food.definitions[1];

describe("versioned category attributes (shape validation is not match evidence)", () => {
  it("models a second category offline without enabling runtime capabilities", () => {
    expect(validateAttributeSet(food, "variant", { "food.net_mass": quantity("0.25", "kg") })).toEqual({ valid: true, issues: [] });
    expect(validateCatalogAttributes("food", "variant", { "food.net_mass": quantity("250", "g") })).toMatchObject({ valid: false, issues: [{ code: "unsupported_category" }] });
  });
  it.each(["unknown", "all", "__proto__", "phone"])("does not default %s to phone", (category) => {
    expect(validateCatalogAttributes(category, "product", {})).toMatchObject({ valid: false, issues: [{ code: "unsupported_category" }] });
  });
  it("rejects cross-category and misplaced Product/Variant attributes", () => {
    const result = validateAttributeSet(phoneAttributeSchema, "variant", {
      "food.net_mass": quantity("250", "g"), "phone.model": { state: "known", kind: "string", value: "iPhone 16 Pro" },
    });
    expect(result.issues).toEqual(expect.arrayContaining([
      { code: "unknown_attribute", attributeId: "food.net_mass" }, { code: "wrong_scope", attributeId: "phone.model" },
    ]));
  });
  it.each([{}, { "phone.model": { state: "unknown" } }, { "phone.model": { state: "conflict" } }, { "phone.model": { state: "not_applicable" } }])("rejects missing/unresolved required facts", (values) => {
    expect(validateCatalogAttributes("phones", "product", values)).toMatchObject({ valid: false });
  });
  it("accepts declared booleans, enums and finite numbers without treating them as evidence", () => {
    expect(validateAttributeSet(food, "product", { "food.recipe": { state: "known", kind: "string", value: "原配方" }, "food.organic": { state: "known", kind: "boolean", value: false } }).valid).toBe(true);
    expect(validateAttributeSet(food, "variant", { "food.net_mass": quantity("250", "g"), "food.flavour": { state: "known", kind: "enum", value: "原味" }, "food.count": { state: "known", kind: "number", value: 2 } }).valid).toBe(true);
  });
  it.each([NaN, Infinity, 0, 101])("rejects invalid/out-of-range numeric input %s", (value) => {
    expect(validateAttributeSet(food, "variant", { "food.net_mass": quantity("250", "g"), "food.count": { state: "known", kind: "number", value } }).valid).toBe(false);
  });
  it.each([
    { state: "known", kind: "enum", value: "未知口味" },
    { state: "known", kind: "string", value: "原味" },
    { state: "inferred", kind: "enum", value: "原味" },
  ])("rejects invalid enum/type/state", (value) => {
    expect(validateAttributeSet(food, "variant", { "food.net_mass": quantity("250", "g"), "food.flavour": value }).valid).toBe(false);
  });
  it("compares explicit mass units exactly without binary floating-point rounding", () => {
    expect(compareAttributeValues(mass, quantity("0.1", "kg"), quantity("100", "g"))).toBe("equal");
    expect(compareAttributeValues(mass, quantity("0.100000001", "kg"), quantity("100", "g"))).toBe("different");
    expect(compareAttributeValues(mass, quantity("9007199254740992", "g"), quantity("9007199254740993", "g"))).toBe("different");
  });
  it.each(["-1", "0", "1e3", "NaN", "0.1234567891", "1,000"])("rejects invalid/unbounded quantity %s", (amount) => {
    expect(compareAttributeValues(mass, quantity(amount, "g"), quantity("1", "g"))).toBe("not_comparable");
  });
  it("does not compare different dimensions, unresolved or display-only values", () => {
    expect(compareAttributeValues(mass, quantity("250", "mL"), quantity("250", "g"))).toBe("not_comparable");
    expect(compareAttributeValues(mass, { state: "unknown" }, quantity("250", "g"))).toBe("not_comparable");
    expect(compareAttributeValues(food.definitions[2], { state: "known", kind: "boolean", value: true }, { state: "known", kind: "boolean", value: true })).toBe("not_comparable");
  });
  it("does not infer phone storage identity across GB/TB conventions", () => {
    const storage = phoneAttributeSchema.definitions.find((entry) => entry.id === "phone.storage")!;
    expect(compareAttributeValues(storage, quantity("1", "TB"), quantity("1024", "GB"))).toBe("different");
  });
  it("rejects an unknown schema category instead of accepting arbitrary definitions", () => {
    const schema = { ...food, categoryId: "unregistered" } as unknown as AttributeSchema;
    expect(validateAttributeSet(schema, "variant", { "food.net_mass": quantity("250", "g") }).valid).toBe(false);
  });
  it("expresses clothing sizes and beauty quantities offline without phone placeholders", () => {
    const clothing: AttributeSchema = { categoryId: "clothing", version: 1, definitions: [
      { id: "clothing.size", label: "尺码（明确尺码体系后使用）", kind: "enum", options: ["CN-M", "CN-L"], scope: "variant", required: true, comparison: "exact" },
    ] };
    const beauty: AttributeSchema = { categoryId: "beauty", version: 1, definitions: [
      { id: "beauty.volume", label: "净含量", kind: "quantity", units: ["mL", "L"], scope: "variant", required: true, comparison: "equivalent_quantity" },
    ] };
    expect(validateAttributeSet(clothing, "variant", { "clothing.size": { state: "known", kind: "enum", value: "CN-M" } }).valid).toBe(true);
    expect(validateAttributeSet(beauty, "variant", { "beauty.volume": quantity("50", "mL") }).valid).toBe(true);
    expect(validateCatalogAttributes("clothing", "variant", {}).valid).toBe(false);
    expect(validateCatalogAttributes("beauty", "variant", {}).valid).toBe(false);
  });
});
