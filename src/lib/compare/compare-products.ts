import { getLowestOffer } from "@/lib/pricing/offers";
import { observeCatalogOffer, evaluatePriceObservation } from "@/lib/pricing/observation";
import { scoreCatalogVariant } from "@/lib/scoring/catalog-score";
import type { Product, ProductVariant } from "@/types/catalog";
import { resolveCategoryCapability } from "@/lib/search/category-context";
import { catalogOfferSourceLabel, catalogScoreSourceDisclosure } from "@/lib/pricing/offer-provenance";
import { canUseOfferFact } from "@/lib/catalog/provenance";

import { parseCompareQuery } from "./query";
import type { CompareMetric, CompareMetricDirection, CompareProductViewModel } from "./types";


function findSpecification(product: Product, matcher: RegExp): string | null {
  return Object.entries(product.specs).find(([label]) => matcher.test(label))?.[1] ?? null;
}

function comparisonSpecification(variant: ProductVariant | undefined): string | null {
  if (!variant) return null;
  const values = [variant.storage, variant.color, variant.region, variant.condition]
    .map((value) => value.trim())
    .filter(Boolean);
  return values.length ? values.join(" · ") : null;
}

function toCompareView(product: Product, selection: Readonly<Record<string, string>>, now: string): CompareProductViewModel {
  const explicit = Object.hasOwn(selection, product.slug);
  const id = explicit ? selection[product.slug] : product.variants.map((v) => v.id).sort()[0];
  const candidates = product.variants.filter((v) => v.id === id && v.productId === product.id);
  const variant = candidates.length === 1 ? candidates[0] : undefined;
  const offers = variant?.offers.filter((offer) => offer.variantId === variant.id && evaluatePriceObservation(observeCatalogOffer(product, offer), {
    product, selectedVariantId: variant.id, objectKey: "retail_item", now,
  }).uses.compare.allowed) ?? [];
  const lowestOffer = getLowestOffer(offers);

  return {
    id: product.id,
    slug: product.slug,
    brand: product.brand,
    name: product.name,
    selectedVariantId: variant?.id ?? null,
    selectionSource: !variant ? "invalid" : explicit ? "explicit" : "automatic",
    valueScore: variant && lowestOffer ? scoreCatalogVariant(product, variant.id).total : null,
    lowestPrice: lowestOffer?.price ?? null,
    lowestPricePlatform: lowestOffer?.platform ?? null,
    lowestPriceSourceLabel: lowestOffer ? catalogOfferSourceLabel(lowestOffer) : null,
    scoreSourceLabel: catalogScoreSourceDisclosure(variant?.offers ?? []),
    comparedSpecification: comparisonSpecification(variant),
    chip: findSpecification(product, /芯片|CPU/i),
    storage: variant?.storage ?? null,
    screen: findSpecification(product, /屏幕/i),
    battery: findSpecification(product, /电池/i),
    camera: findSpecification(product, /摄|影像/i),
    rating: lowestOffer && canUseOfferFact(lowestOffer, "rating", "compare") ? lowestOffer.rating : null,
    sales: lowestOffer && canUseOfferFact(lowestOffer, "sales", "compare") ? lowestOffer.sales : null,
    offerCount: offers.length,
  };
}

/** Resolves valid catalog products in URL order and projects deterministic comparison data. */
export function buildCompareProducts(products: Product[], requestedSlugs: string[], selection: Readonly<Record<string, string>> = {}): CompareProductViewModel[] {
  const catalogBySlug = new Map(products.map((product) => [product.slug, product]));

  return parseCompareQuery(requestedSlugs)
    .map((slug) => catalogBySlug.get(slug))
    .filter((product): product is Product => product !== undefined && product.category === "phone" && resolveCategoryCapability("phones").status === "supported")
    .map((product) => toCompareView(product, selection, new Date().toISOString()));
}

/** Returns the best present value only; nulls never compete as zero. */
export function getBestCompareValue(
  products: CompareProductViewModel[],
  metric: CompareMetric,
  direction: CompareMetricDirection,
): number | null {
  const values = products.map((product) => product[metric]).filter((value): value is number => value !== null);
  if (!values.length) return null;

  return direction === "highest" ? Math.max(...values) : Math.min(...values);
}
