import type { AttributeDefinition, AttributeIssue, AttributeSchema, AttributeScope, AttributeValidation, AttributeValue, QuantityUnit } from "@/types/catalog-attributes";
import { resolveCategoryCapability } from "@/lib/search/category-context";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Max 18 integer and 9 fractional digits; never round input or accept exponents. */
export function parseExactPositiveDecimal(value: unknown): { coefficient: bigint; scale: bigint } | null {
  if (typeof value !== "string" || !/^(0|[1-9]\d{0,17})(\.\d{1,9})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const coefficient = BigInt(whole + fraction);
  return coefficient > BigInt(0) ? { coefficient, scale: BigInt(10) ** BigInt(fraction.length) } : null;
}

function validKnownValue(definition: AttributeDefinition, value: unknown): value is Extract<AttributeValue, { state: "known" }> {
  if (!record(value) || value.state !== "known" || value.kind !== definition.kind) return false;
  switch (definition.kind) {
    case "string": return typeof value.value === "string" && value.value.trim().length > 0;
    case "enum": return typeof value.value === "string" && definition.options.includes(value.value);
    case "boolean": return typeof value.value === "boolean";
    case "number": return typeof value.value === "number" && Number.isFinite(value.value)
      && (definition.min === undefined || value.value >= definition.min)
      && (definition.max === undefined || value.value <= definition.max);
    case "quantity": return parseExactPositiveDecimal(value.amount) !== null && definition.units.includes(value.unit as QuantityUnit);
  }
}

/**
 * Definition-local shape validation, usable by offline planned-category fixtures.
 * A valid set is NOT structured supplier evidence, SKU identity, price binding,
 * provenance, or permission to execute an unimplemented category strategy.
 */
export function validateAttributeSet(schema: AttributeSchema, scope: AttributeScope, values: Readonly<Record<string, unknown>>): AttributeValidation {
  const issues: AttributeIssue[] = [];
  const category = resolveCategoryCapability(schema.categoryId);
  if (category.status === "unsupported" || category.status === "aggregate") return { valid: false, issues: [{ code: "unsupported_category" }] };
  if (!Number.isSafeInteger(schema.version) || schema.version < 1
    || new Set(schema.definitions.map((definition) => definition.id)).size !== schema.definitions.length
    || !record(values)) return { valid: false, issues: [{ code: "invalid_schema" }] };
  const definitions = new Map(schema.definitions.map((definition) => [definition.id, definition]));
  for (const [attributeId, value] of Object.entries(values)) {
    const definition = definitions.get(attributeId);
    if (!definition) issues.push({ code: "unknown_attribute", attributeId });
    else if (definition.scope !== scope) issues.push({ code: "wrong_scope", attributeId });
    else if (!(record(value) && ["unknown", "not_applicable", "conflict"].includes(String(value.state)))
      && !validKnownValue(definition, value)) issues.push({ code: "invalid_value", attributeId });
  }
  for (const definition of schema.definitions) {
    const value = values[definition.id];
    if (definition.scope === scope && definition.required
      && (!Object.hasOwn(values, definition.id) || !record(value) || value.state !== "known")) {
      issues.push({ code: "missing_required", attributeId: definition.id });
    }
  }
  return { valid: issues.length === 0, issues };
}

// Only explicit mass/volume/count conversions. No inferred GB/TB storage convention.
const convertibleUnits: Partial<Record<QuantityUnit, { dimension: string; multiplier: number }>> = {
  mg: { dimension: "mass", multiplier: 1 }, g: { dimension: "mass", multiplier: 1000 }, kg: { dimension: "mass", multiplier: 1000000 },
  mL: { dimension: "volume", multiplier: 1 }, L: { dimension: "volume", multiplier: 1000 }, count: { dimension: "count", multiplier: 1 },
};

/** Attribute equality only, never a Product/Variant match or comparable price gate. */
export function compareAttributeValues(definition: AttributeDefinition, left: unknown, right: unknown): "equal" | "different" | "not_comparable" {
  if (definition.comparison === "display_only" || !validKnownValue(definition, left) || !validKnownValue(definition, right)) return "not_comparable";
  if (left.kind === "quantity" && right.kind === "quantity") {
    let leftMultiplier = 1;
    let rightMultiplier = 1;
    if (definition.comparison === "equivalent_quantity") {
      const l = convertibleUnits[left.unit];
      const r = convertibleUnits[right.unit];
      if (!l || !r || l.dimension !== r.dimension) return "not_comparable";
      leftMultiplier = l.multiplier;
      rightMultiplier = r.multiplier;
    } else if (left.unit !== right.unit) return "different";
    const l = parseExactPositiveDecimal(left.amount)!;
    const r = parseExactPositiveDecimal(right.amount)!;
    return l.coefficient * BigInt(leftMultiplier) * r.scale === r.coefficient * BigInt(rightMultiplier) * l.scale ? "equal" : "different";
  }
  if (left.kind === "quantity" || right.kind === "quantity") return "not_comparable";
  return left.value === right.value ? "equal" : "different";
}
