import { describe, expect, it } from "vitest";
import type { AttributeCatalogProduct, AttributeSchema } from "@/types/catalog-attributes";
import { evaluateAttributeEvidence, type OfflineAttributeEvidence } from "./attribute-evidence";
import { matchCategoryProduct } from "./category-policy";
import { phones } from "@/data/phones";

const text = (value: string) => ({ state: "known" as const, kind: "string" as const, value });
const schema: AttributeSchema = { categoryId: "clothing", version: 1, definitions: [
  { id: "style", label: "款号", scope: "product", required: true, kind: "string", comparison: "exact" },
  { id: "cut", label: "款式", scope: "product", required: true, kind: "string", comparison: "exact" },
  { id: "color", label: "颜色", scope: "variant", required: true, kind: "string", comparison: "exact" },
  { id: "size", label: "尺码", scope: "variant", required: true, kind: "enum", options: ["M", "L"], comparison: "exact" },
  { id: "sizeSystem", label: "尺码体系", scope: "variant", required: true, kind: "enum", options: ["CN", "US"], comparison: "exact" },
] };
const target: AttributeCatalogProduct = { id: "own-shirt", slug: "own-shirt", name: "合成衬衫", brand: "Own", categoryId: "clothing", description: "", image: "", displaySpecs: {}, attributeSchemaVersion: 1,
  attributes: { style: text("S1"), cut: text("regular") }, variants: [{ id: "own-shirt-cn-m-blue", productId: "own-shirt", offers: [],
    attributes: { color: text("blue"), size: { state: "known", kind: "enum", value: "M" }, sizeSystem: { state: "known", kind: "enum", value: "CN" } } }] };
function fixture(): OfflineAttributeEvidence {
  return { origin: "synthetic_fixture", source: "structured", categoryId: "clothing", schemaVersion: 1, productId: target.id, brand: target.brand,
    productAttributes: structuredClone(target.attributes), variantAttributes: structuredClone(target.variants[0].attributes),
    identity: { platform: "fixture", externalProductId: "listing-1", externalSkuId: "sku-1", targetProductId: target.id },
    price: { platform: "fixture", externalProductId: "listing-1", externalSkuId: "sku-1", amount: 100, currency: "CNY", kind: "unconditional" } };
}
function run(e = fixture(), p = target) { return evaluateAttributeEvidence(schema, p, e); }
describe("offline generic attribute evidence, never official admission", () => {
  it("separates sufficient attributes and full synthetic binding without granting real identity/price", () => {
    expect(run()).toMatchObject({ attributeEvidence: { status: "matched" }, skuBinding: { status: "sufficient" }, confirmedVariantId: null, unconditionalSkuPrice: null, purpose: "offline_contract" });
    expect(matchCategoryProduct({ categoryId: "clothing", product: phones[0], title: "合成衬衫" }).status).toBe("planned");
  });
  it.each(["style", "cut"])("rejects different product %s even if its title would be identical", (key) => {
    const e = fixture(); e.productAttributes = { ...e.productAttributes, [key]: text("other") };
    expect(run(e).attributeEvidence.status).toBe("conflict");
  });
  it.each(["brand", "productId"] as const)("rejects conflicting %s", (key) => {
    const e = fixture(); e[key] = "other";
    expect(run(e).attributeEvidence.status).toBe("conflict");
  });
  it.each(["color", "size", "sizeSystem"])("rejects different %s without guessed conversions", (key) => {
    const e = fixture(); e.variantAttributes = { ...e.variantAttributes, [key]: key === "color" ? text("red") : { state: "known", kind: "enum", value: key === "size" ? "L" : "US" } };
    expect(run(e).attributeEvidence.status).toBe("conflict");
  });
  it.each(["unknown", "not_applicable", "conflict"] as const)("rejects required %s attribute even in a one-Variant Catalog", (state) => {
    const e = fixture(); e.variantAttributes = { ...e.variantAttributes, size: { state } };
    expect(run(e).attributeEvidence.status).not.toBe("matched");
    expect(run(e).skuBinding.status).toBe("not_evaluated");
  });
  it("rejects missing, unknown keys and wrong-scope fields", () => {
    const e = fixture(); e.variantAttributes = { color: text("blue") };
    expect(run(e).attributeEvidence.status).toBe("insufficient_evidence");
    e.variantAttributes = { ...target.variants[0].attributes, style: text("S1") };
    expect(run(e).attributeEvidence.status).not.toBe("matched");
    e.variantAttributes = { ...target.variants[0].attributes, unregistered: text("x") };
    expect(run(e).attributeEvidence.status).not.toBe("matched");
  });
  it.each(["title_only", "none"] as const)("rejects %s evidence even with complete-looking values", (source) => {
    const e = fixture(); e.source = source;
    expect(run(e).attributeEvidence.status).toBe("insufficient_evidence");
  });
  it("does not treat untrusted data or an unknown version as evidence", () => {
    const e = fixture(); e.origin = "untrusted";
    expect(run(e).attributeEvidence.reason).toBe("untrusted_evidence");
    e.origin = "synthetic_fixture"; e.schemaVersion = 2;
    expect(run(e).attributeEvidence.reason).toBe("unsupported_version");
  });
  it.each(["missing", "foreign_product", "wrong_sku_price", "conditional"])("keeps attributes separate from %s SKU binding", (kind) => {
    const e = fixture();
    if (kind === "missing") e.identity!.externalSkuId = "";
    if (kind === "foreign_product") e.identity!.targetProductId = "other";
    if (kind === "wrong_sku_price") e.price!.externalSkuId = "other";
    if (kind === "conditional") e.price!.kind = "conditional";
    expect(run(e).attributeEvidence.status).toBe("matched");
    expect(run(e).skuBinding.status).not.toBe("sufficient");
    expect(run(e).unconditionalSkuPrice).toBeNull();
  });
  it("rejects ambiguous or foreign Catalog Variants without borrowing identity", () => {
    expect(run(fixture(), { ...target, variants: [target.variants[0], { ...target.variants[0], id: "second" }] }).attributeEvidence.status).toBe("ambiguous");
    expect(run(fixture(), { ...target, variants: [{ ...target.variants[0], productId: "other" }] }).attributeEvidence.status).toBe("conflict");
  });
  it("does not authorize optional unit equivalence through an offline schema", () => {
    const contract: AttributeSchema = { ...schema, definitions: [...schema.definitions,
      { id: "mass", label: "重量", scope: "variant", required: false, kind: "quantity", units: ["g", "kg"], comparison: "equivalent_quantity" }] };
    expect(evaluateAttributeEvidence(contract, target, fixture()).attributeEvidence.status).not.toBe("matched");
  });
  it.each(["platform", "externalProductId"] as const)("rejects a price belonging to another %s", (key) => {
    const e = fixture(); e.price![key] = "foreign";
    expect(run(e).skuBinding).toEqual({ status: "conflict", reason: "price_identity_mismatch" });
  });
  it.each([0, -1, NaN, Infinity])("rejects invalid bound amount %s", (amount) => {
    const e = fixture(); e.price!.amount = amount;
    expect(run(e).skuBinding.status).toBe("insufficient_evidence");
  });
  it("does not mutate inputs or grant qualification through the K2-A1 gate", () => {
    const e = fixture(); const before = structuredClone({ target, schema, e });
    run(e);
    expect({ target, schema, e }).toEqual(before);
    expect(run(e)).not.toHaveProperty("variantId");
    expect(run(e)).not.toHaveProperty("comparablePrice");
  });
});
