import { afterEach, describe, expect, it, vi } from "vitest";
import { phones } from "@/data/phones";
import * as categories from "@/lib/search/category-context";
import { matchPhoneCatalogProductIdentity } from "@/lib/search/catalog-query-match";
import { matchPhoneSkuEvidence, type PhoneSkuEvidence } from "./evidence";
import { matchCategoryProduct } from "./category-policy";

const product = phones[0];
const variant = product.variants[0];
function evidence(): PhoneSkuEvidence {
  return { source: "structured", identity: { platform: "fixture", externalProductId: "own-listing", externalSkuId: "own-sku" },
    attributes: { model: product.name, storage: variant.storage, color: variant.color, region: variant.region, condition: variant.condition },
    price: { platform: "fixture", externalProductId: "own-listing", externalSkuId: "own-sku", amount: 7000, currency: "CNY", kind: "unconditional" } };
}
function run(skuEvidence: PhoneSkuEvidence = evidence(), title = product.name) {
  return matchCategoryProduct({ categoryId: "phones", product, title, skuEvidence });
}
afterEach(() => vi.restoreAllMocks());
describe("category matching dispatcher: admission is not provenance or authorization", () => {
  it.each(phones)("keeps the existing SKU contract golden for $slug without mutation", (phone) => {
    const before = structuredClone(phone);
    const v = phone.variants[0];
    const e = evidence();
    e.attributes = { model: phone.name, storage: v.storage, color: v.color, region: v.region, condition: v.condition };
    const result = matchCategoryProduct({ categoryId: "phones", product: phone, title: phone.name, skuEvidence: e });
    expect(result.productMatch).toEqual(matchPhoneCatalogProductIdentity(phone, phone.name));
    expect(result.skuMatch).toEqual(matchPhoneSkuEvidence(phone, e));
    expect(result.confirmedVariantId).toBe(v.id);
    expect(phone).toEqual(before);
  });
  it("preserves phone Product and full SKU golden results", () => {
    const result = run();
    expect(result.productMatch).toEqual(matchPhoneCatalogProductIdentity(product, product.name));
    expect(result.skuMatch).toEqual(matchPhoneSkuEvidence(product, evidence()));
    expect(result).toMatchObject({ status: "matched", reason: "ready", confirmedVariantId: variant.id, unconditionalSkuPrice: 7000 });
  });
  it.each(["clothing", "food", "beauty", "appliances", "computers", "household", "headphones"])("refuses planned %s before evaluating a phone", (categoryId) => {
    expect(matchCategoryProduct({ categoryId, product, title: product.name, skuEvidence: evidence() })).toMatchObject({ status: "planned", reason: "category_planned", productMatch: null, confirmedVariantId: null, unconditionalSkuPrice: null });
  });
  it.each(["all", "unknown", "phone", "__proto__", "constructor", null, undefined])("refuses unknown/aggregate %s", (categoryId) => {
    expect(matchCategoryProduct({ categoryId, product, title: product.name })).toMatchObject({ status: "unsupported", confirmedVariantId: null, productMatch: null });
  });
  it("refuses supported categories with a missing implementation declaration", () => {
    vi.spyOn(categories, "resolveCategoryCapability").mockReturnValue({ status: "supported", config: { ...categories.searchCategoryRegistry.phones, matcher: null } });
    expect(run()).toMatchObject({ status: "unsupported", reason: "strategy_unavailable", productMatch: null });
  });
  it.each(["iPhone 16 Pro Max", "iPhone 16 Plus", "iPhone 16 Pro 手机壳", "iPhone 16 Pro 维修屏幕", "iPhone 16 Pro 模型机", "iPhone 16 Pro / iPhone 16 Pro Max"])("keeps strict Product rejection for %s", (title) => {
    const result = run(evidence(), title);
    expect(result.productMatch).toEqual(matchPhoneCatalogProductIdentity(product, title));
    expect(result.status).toBe("rejected");
    expect(result.confirmedVariantId).toBeNull();
    expect(result.skuMatch).toBeNull();
  });
  it.each(["title_only", "none"] as const)("never confirms a %s Variant or SKU price", (source) => {
    expect(run({ ...evidence(), source })).toMatchObject({ status: "rejected", reason: "structured_required", confirmedVariantId: null, unconditionalSkuPrice: null });
  });
  it("does not upgrade basic structured attribute match into complete SKU identity", () => {
    const e = evidence(); delete e.identity;
    expect(run(e)).toMatchObject({ status: "rejected", reason: "missing_sku_identity", attributeMatch: { status: "matched" }, confirmedVariantId: null, unconditionalSkuPrice: null });
  });
  it.each(["model", "storage", "color", "region", "condition"] as const)("requires %s even for a single Catalog Variant", (key) => {
    const e = evidence(); delete e.attributes[key];
    expect(matchCategoryProduct({ categoryId: "phones", product: { ...product, variants: [variant] }, title: product.name, skuEvidence: e })).toMatchObject({ status: "rejected", reason: "incomplete_attributes", confirmedVariantId: null });
  });
  it.each(["conditional", "product_reference"] as const)("does not select %s prices", (kind) => {
    const e = evidence(); e.price!.kind = kind;
    expect(run(e)).toMatchObject({ reason: "unconditional_sku_price_required", unconditionalSkuPrice: null });
  });
  it("rejects price identity mismatch, attribute conflict and ambiguous Variants", () => {
    const e = evidence(); e.price!.externalSkuId = "other";
    expect(run(e).reason).toBe("price_identity_mismatch");
    const conflict = evidence(); conflict.attributes.color = "different";
    expect(run(conflict).reason).toBe("variant_conflict");
    expect(matchCategoryProduct({ categoryId: "phones", product: { ...product, variants: [variant, { ...variant, id: "another" }] }, title: product.name, skuEvidence: evidence() }).reason).toBe("variant_ambiguous");
  });
  it("rejects a mismatched Product category without calling the legacy phone helper", () => {
    expect(matchCategoryProduct({ categoryId: "phones", product: { ...product, category: "clothing" } as unknown as typeof product, title: product.name })).toMatchObject({ reason: "category_mismatch", productMatch: null });
  });
  it("retains Product-level diagnosis when SKU evidence is absent", () => {
    expect(matchCategoryProduct({ categoryId: "phones", product, title: product.name })).toMatchObject({ status: "rejected", productMatch: { status: "matched" }, reason: "structured_required", confirmedVariantId: null });
  });
});
