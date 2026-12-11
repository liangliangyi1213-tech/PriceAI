import { describe, expect, it } from "vitest";
import { phones } from "@/data/phones";
import { projectLegacyPhoneProduct } from "./phone-attributes";
import { preparePhoneAttributeBackfill, type AttributeSnapshot } from "./attribute-backfill";

const empty = (): AttributeSnapshot => ({ attributes: null, attribute_schema_version: null });
function input() {
  const product = structuredClone(phones[0]);
  return { product, snapshot: { product: empty(), variants: product.variants.map((v) => ({ id: v.id, product_id: v.productId, ...empty() })) } };
}
describe("pure phone backfill preparation (no database writer)", () => {
  it("plans only additive fields with null and legacy-value compare-and-set guards", () => {
    const { product, snapshot } = input();
    const before = structuredClone({ product, snapshot });
    const result = preparePhoneAttributeBackfill(product, snapshot);
    expect(result.status).toBe("ready");
    if (result.status !== "ready") throw new Error("unexpected blocked plan");
    expect(result.patches).toHaveLength(3);
    for (const patch of result.patches) {
      expect(Object.keys(patch.values).sort()).toEqual(["attribute_schema_version", "attributes"]);
      expect(patch.expected).toMatchObject({ attributes: null, attribute_schema_version: null });
    }
    expect(result.patches[0]).toMatchObject({ table: "products", id: product.id, expected: { legacy: { category: "phone", name: product.name } } });
    expect(result.patches[1]).toMatchObject({ table: "product_variants", id: product.variants[0].id, expected: { legacy: { product_id: product.id, storage: "256GB", color: "黑色", region: "国行", condition: "全新" } } });
    expect({ product, snapshot }).toEqual(before);
  });
  it("returns no patches on repeat with matching persisted attributes", () => {
    const { product, snapshot } = input();
    const projected = projectLegacyPhoneProduct(product);
    if (!projected.ok) throw new Error("fixture failed");
    snapshot.product = { attribute_schema_version: 1, attributes: projected.product.attributes };
    snapshot.variants.forEach((v, i) => { v.attribute_schema_version = 1; v.attributes = projected.product.variants[i].attributes; });
    // JSONB does not preserve object key order; it must not create a new patch.
    snapshot.product.attributes = { "phone.model": { value: product.name, kind: "string", state: "known" } };
    snapshot.variants[0].attributes = Object.fromEntries(Object.entries(projected.product.variants[0].attributes).reverse());
    expect(preparePhoneAttributeBackfill(product, snapshot)).toEqual({ status: "ready", patches: [] });
  });
  it.each([
    [{ attributes: {}, attribute_schema_version: null }, "partial_metadata"],
    [{ attributes: null, attribute_schema_version: 1 }, "partial_metadata"],
    [{ attributes: {}, attribute_schema_version: 2 }, "unsupported_version"],
    [{ attributes: {}, attribute_schema_version: 1 }, "attribute_conflict"],
  ] as const)("blocks conflicting/partial/future data without partial output", (existing, reason) => {
    const { product, snapshot } = input();
    snapshot.variants[1] = { ...snapshot.variants[1], ...existing };
    expect(preparePhoneAttributeBackfill(product, snapshot)).toEqual({ status: "blocked", reason, patches: [] });
  });
  it("blocks changed legacy facts rather than overwriting an old attribute snapshot", () => {
    const { product, snapshot } = input();
    const projected = projectLegacyPhoneProduct(product);
    if (!projected.ok) throw new Error("fixture failed");
    snapshot.product = { attributes: projected.product.attributes, attribute_schema_version: 1 };
    product.name = "iPhone 16 Pro Max";
    expect(preparePhoneAttributeBackfill(product, snapshot)).toEqual({ status: "blocked", reason: "attribute_conflict", patches: [] });
  });
  it("rejects missing/foreign/duplicate snapshot identities", () => {
    const { product, snapshot } = input();
    snapshot.variants[0].product_id = "foreign";
    expect(preparePhoneAttributeBackfill(product, snapshot).status).toBe("blocked");
    snapshot.variants[0].product_id = product.id;
    snapshot.variants[1] = snapshot.variants[0];
    expect(preparePhoneAttributeBackfill(product, snapshot).status).toBe("blocked");
    snapshot.variants.pop();
    expect(preparePhoneAttributeBackfill(product, snapshot).status).toBe("blocked");
  });
  it("does not fabricate missing legacy attributes", () => {
    const { product, snapshot } = input();
    product.variants[0].region = "";
    expect(preparePhoneAttributeBackfill(product, snapshot)).toEqual({ status: "blocked", reason: "invalid_legacy_phone", patches: [] });
  });
});
