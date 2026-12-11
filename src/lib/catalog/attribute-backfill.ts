import type { Product } from "@/types/catalog";
import type { AttributeBag } from "@/types/catalog-attributes";
import { projectLegacyPhoneProduct } from "./phone-attributes";

export type AttributeSnapshot = { attributes: unknown | null; attribute_schema_version: number | null };
type Snapshot = { product: AttributeSnapshot; variants: readonly (AttributeSnapshot & { id: string; product_id: string })[] };
type Patch = Readonly<{
  table: "products" | "product_variants";
  id: string;
  values: { attributes: AttributeBag; attribute_schema_version: 1 };
  expected: { attributes: null; attribute_schema_version: null; legacy: Readonly<Record<string, string>> };
}>;
type Reason = "invalid_legacy_phone" | "identity_mismatch" | "partial_metadata" | "unsupported_version" | "attribute_conflict";
type Plan = { status: "ready"; patches: readonly Patch[] } | { status: "blocked"; reason: Reason; patches: readonly [] };

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "undefined";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
}

function disposition(snapshot: AttributeSnapshot, attributes: AttributeBag): "patch" | "unchanged" | Reason {
  if (snapshot.attributes === null && snapshot.attribute_schema_version === null) return "patch";
  if (snapshot.attributes === null || snapshot.attribute_schema_version === null) return "partial_metadata";
  if (snapshot.attribute_schema_version !== 1) return "unsupported_version";
  return canonical(snapshot.attributes) === canonical(attributes) ? "unchanged" : "attribute_conflict";
}

/**
 * Pure preparation, never SQL execution or write admission. A future writer must
 * apply ALL expected conditions atomically and stop on any zero-row CAS conflict.
 * No references to a client, environment variables, platform APIs or credentials.
 */
export function preparePhoneAttributeBackfill(product: Product, snapshot: Snapshot): Plan {
  const blocked = (reason: Reason): Plan => ({ status: "blocked", reason, patches: [] });
  const projected = projectLegacyPhoneProduct(product);
  if (!projected.ok) return blocked(projected.reason === "identity_mismatch" ? "identity_mismatch" : "invalid_legacy_phone");
  const rows = new Map(snapshot.variants.map((row) => [row.id, row]));
  if (rows.size !== snapshot.variants.length || rows.size !== product.variants.length
    || product.variants.some((variant) => rows.get(variant.id)?.product_id !== product.id)) return blocked("identity_mismatch");
  const patches: Patch[] = [];
  const targets = [
    { table: "products" as const, id: product.id, snapshot: snapshot.product, attributes: projected.product.attributes, legacy: { category: "phone", name: product.name } as Record<string, string> },
    ...projected.product.variants.map((variant, index) => {
      const old = product.variants[index];
      return { table: "product_variants" as const, id: variant.id, snapshot: rows.get(variant.id)!, attributes: variant.attributes,
        legacy: { product_id: old.productId, storage: old.storage, color: old.color, region: old.region, condition: old.condition } };
    }),
  ];
  for (const target of targets) {
    const action = disposition(target.snapshot, target.attributes);
    if (action !== "patch" && action !== "unchanged") return blocked(action);
    if (action === "patch") patches.push({ table: target.table, id: target.id,
      values: { attributes: target.attributes, attribute_schema_version: 1 },
      expected: { attributes: null, attribute_schema_version: null, legacy: target.legacy },
    });
  }
  return { status: "ready", patches };
}
