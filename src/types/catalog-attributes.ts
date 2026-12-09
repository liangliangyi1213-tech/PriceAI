import type { Offer } from "./catalog";
import type { SearchCategoryId } from "@/lib/search/category-context";

export type CatalogCategoryId = Exclude<SearchCategoryId, "all">;
export type AttributeScope = "product" | "variant";
export type QuantityUnit = "GB" | "TB" | "mg" | "g" | "kg" | "mL" | "L" | "count";
export type AttributeValue =
  | Readonly<{ state: "unknown" | "not_applicable" | "conflict" }>
  | Readonly<{ state: "known"; kind: "string" | "enum"; value: string }>
  | Readonly<{ state: "known"; kind: "number"; value: number }>
  | Readonly<{ state: "known"; kind: "boolean"; value: boolean }>
  // Bounded decimal text: no IEEE-754 coercion of quantities or implicit units.
  | Readonly<{ state: "known"; kind: "quantity"; amount: string; unit: QuantityUnit }>;
export type AttributeBag = Readonly<Record<string, AttributeValue>>;

type DefinitionBase = Readonly<{
  id: string;
  label: string;
  scope: AttributeScope;
  required: boolean;
}>;
export type AttributeDefinition = DefinitionBase & (
  | Readonly<{ kind: "string" | "boolean"; comparison: "exact" | "display_only" }>
  | Readonly<{ kind: "enum"; options: readonly string[]; comparison: "exact" | "display_only" }>
  | Readonly<{ kind: "number"; min?: number; max?: number; comparison: "exact" | "display_only" }>
  | Readonly<{ kind: "quantity"; units: readonly QuantityUnit[]; comparison: "exact" | "equivalent_quantity" | "display_only" }>
);
export type AttributeSchema = Readonly<{
  categoryId: CatalogCategoryId;
  version: number;
  definitions: readonly AttributeDefinition[];
}>;

/** Read-model contract only. No evidence, authorization, Score or write admission. */
export type AttributeCatalogVariant = Readonly<{
  id: string;
  productId: string;
  attributes: AttributeBag;
  offers: readonly Readonly<Offer>[];
  // Catalog algorithm input, never a platform performance fact or a generic SKU dimension.
  algorithmInputs?: Readonly<{ policy: "phone_v1"; performance: number | null }>;
}>;
export type AttributeCatalogProduct = Readonly<{
  id: string;
  slug: string;
  brand: string;
  name: string;
  categoryId: CatalogCategoryId;
  description: string;
  image: string;
  displaySpecs: Readonly<Record<string, string>>;
  attributeSchemaVersion: number;
  attributes: AttributeBag;
  variants: readonly AttributeCatalogVariant[];
}>;

export type AttributeIssue = Readonly<{
  code: "unsupported_category" | "invalid_schema" | "unknown_attribute" | "wrong_scope" | "missing_required" | "invalid_value";
  attributeId?: string;
}>;
export type AttributeValidation = Readonly<{ valid: boolean; issues: readonly AttributeIssue[] }>;
