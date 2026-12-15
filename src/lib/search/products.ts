import { getLowestOffer } from "@/lib/pricing/offers";
import { evaluatePriceObservation, observeCatalogOffer, type PriceEligibility } from "@/lib/pricing/observation";
import { scoreCatalogVariant } from "@/lib/scoring/catalog-score";
import type { Offer, Product, ProductVariant } from "@/types/catalog";

import type { ProductSearchQuery, ProductSearchSort } from "./query";
import type { LivePinduoduoOffer } from "./pinduoduo-live-offer";
import type { LiveTaobaoProductOffer } from "./taobao-live-offer";
import { allowsPhoneCatalogMatch, matchesCatalogProductBrand, normalizeCatalogBrandAliases } from "./catalog-query-match";
import { canParticipateInComparablePrice } from "@/lib/matching/evidence";
import { canUseOfferFact } from "@/lib/catalog/provenance";

export type ProductSearchRow = {
  product: Product;
  lowestOffer?: Offer;
  valueScore: number | null;
  rating: number | null;
  sales: number | null;
  platformCount: number;
  livePinduoduoOffers: readonly LivePinduoduoOffer[];
  liveTaobaoOffers: readonly LiveTaobaoProductOffer[];
  selectedVariantId: string | null;
  comparableLiveLowestPrice: number | null;
  displayLowestPrice: number | null;
  relevance: number;
  catalogIndex: number;
};

function compact(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/[\s_-]+/g, "");
}

function searchableVariantText(variant: ProductVariant): string {
  return [variant.storage, variant.color, variant.region, variant.condition].join(" ");
}

function getRelevance(product: Product, query: string | undefined): number {
  if (!query) return 0;
  if (!allowsPhoneCatalogMatch(product, query)) return -1;

  const needle = compact(normalizeCatalogBrandAliases(query));
  if (!needle) return 0;
  const name = compact(normalizeCatalogBrandAliases(product.name));
  const brand = compact(normalizeCatalogBrandAliases(product.brand));
  const variantText = compact(product.variants.map(searchableVariantText).join(" "));
  const specs = compact(Object.values(product.specs).join(" "));
  const description = compact(product.description);
  const category = product.category === "phone" ? "手机phone" : product.category;
  const searchableText = compact(normalizeCatalogBrandAliases([product.name, product.brand, variantText, specs, description, category].join(" ")));
  const queryTokens = normalizeCatalogBrandAliases(query).trim().split(/[\s_-]+/).map(compact).filter(Boolean);

  if (name === needle) return 1_000;
  if (name.startsWith(needle)) return 900;
  if (name.includes(needle)) return 800;
  if (brand === needle) return 700;
  if (brand.includes(needle)) return 650;
  if (variantText.includes(needle)) return 500;
  if (specs.includes(needle)) return 400;
  if (queryTokens.length > 1 && queryTokens.every((token) => searchableText.includes(token))) return 300;
  if (description.includes(needle) || compact(category).includes(needle)) return 200;
  return -1;
}

function getProductMetrics(
  product: Product,
  catalogIndex: number,
  relevance: number,
  livePinduoduoOffers: readonly LivePinduoduoOffer[],
  liveTaobaoOffers: readonly LiveTaobaoProductOffer[],
  catalogPriceTime?: string,
): { row: ProductSearchRow; filterLowestPrice: number | null } {
  // Opt-in phone search only. Evaluate each associated Catalog record once;
  // the original shared/home path below retains its existing fact policy.
  const eligibility = new Map<Offer, PriceEligibility>();
  if (catalogPriceTime !== undefined) {
    for (const variant of product.variants) for (const offer of variant.offers) {
      if (variant.productId !== product.id || offer.variantId !== variant.id) continue;
      eligibility.set(offer, evaluatePriceObservation(observeCatalogOffer(product, offer), {
        product, selectedVariantId: variant.id, objectKey: "retail_item", now: catalogPriceTime,
      }));
    }
  }
  const allowed = (offer: Offer, usage: "catalogSort" | "catalogFilter") => catalogPriceTime === undefined
    ? canUseOfferFact(offer, "price", usage === "catalogSort" ? "sort" : "filter")
    : eligibility.get(offer)?.uses[usage].allowed === true;
  const variantOffers = product.variants
    .map((variant) => ({
      variant,
      offer: getLowestOffer(variant.offers.filter((offer) => allowed(offer, "catalogSort"))),
    }))
    .filter((entry): entry is { variant: ProductVariant; offer: Offer } => entry.offer !== undefined);
  const lowestEntry = variantOffers.reduce<{ variant: ProductVariant; offer: Offer } | undefined>(
    (lowest, entry) => !lowest || entry.offer.price < lowest.offer.price ? entry : lowest,
    undefined,
  );
  const lowestOffer = lowestEntry?.offer;
  const valueScore = lowestEntry ? scoreCatalogVariant(product, lowestEntry.variant.id).total : null;
  const rating = lowestOffer && canUseOfferFact(lowestOffer, "rating", "sort") ? lowestOffer.rating : null;
  const sales = lowestOffer && canUseOfferFact(lowestOffer, "sales", "sort") ? lowestOffer.sales : null;
  const platformCount = new Set(variantOffers.map((entry) => entry.offer.platform)).size;
  const comparableLiveOffers = lowestEntry
    ? livePinduoduoOffers.filter((offer) => canParticipateInComparablePrice(offer, lowestEntry.variant.id))
    : [];
  const liveLowestPrice = comparableLiveOffers.reduce<number | null>((lowest, offer) => {
    if (!Number.isFinite(offer.price) || offer.price <= 0) return lowest;
    return lowest === null || offer.price < lowest ? offer.price : lowest;
  }, null);
  const persistedLowestPrice = lowestOffer?.price ?? null;
  const displayLowestPrice = liveLowestPrice === null
    ? persistedLowestPrice
    : persistedLowestPrice === null ? liveLowestPrice : Math.min(persistedLowestPrice, liveLowestPrice);
  // Filter eligibility is independent of display/sort eligibility, even though
  // today's canonical recorded/demo policies permit the same valid prices.
  const filterCatalogPrice = catalogPriceTime === undefined ? persistedLowestPrice
    : getLowestOffer(product.variants.flatMap((v) => v.offers).filter((offer) => allowed(offer, "catalogFilter")))?.price ?? null;
  const filterLowestPrice = liveLowestPrice === null ? filterCatalogPrice
    : filterCatalogPrice === null ? liveLowestPrice : Math.min(filterCatalogPrice, liveLowestPrice);

  return { filterLowestPrice, row: {
    product,
    lowestOffer,
    valueScore,
    rating,
    sales,
    platformCount,
    livePinduoduoOffers,
    liveTaobaoOffers,
    selectedVariantId: lowestEntry?.variant.id ?? null,
    comparableLiveLowestPrice: liveLowestPrice,
    displayLowestPrice,
    relevance,
    catalogIndex,
  } };
}

function matchesBrands(product: Product, brands: string[] | undefined): boolean {
  if (!brands?.length) return true;
  return brands.some((brand) => matchesCatalogProductBrand(product, brand));
}

function hasMetricInRange(value: number | null | undefined, min: number | undefined, max: number | undefined): boolean {
  if (min === undefined && max === undefined) return true;
  if (value === null || value === undefined) return false;
  return (min === undefined || value >= min) && (max === undefined || value <= max);
}

function compareMetricDescending(left: number | null, right: number | null): number {
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return right - left;
}

function compareMetricAscending(left: number | null, right: number | null): number {
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return left - right;
}

function compareBySort(left: ProductSearchRow, right: ProductSearchRow, sort: ProductSearchSort): number {
  if (sort === "price_asc") {
    return compareMetricAscending(left.displayLowestPrice, right.displayLowestPrice);
  }
  if (sort === "price_desc") return compareMetricDescending(left.displayLowestPrice, right.displayLowestPrice);
  if (sort === "score_desc") return compareMetricDescending(left.valueScore, right.valueScore);
  if (sort === "rating_desc") return compareMetricDescending(left.rating, right.rating);
  if (sort === "sales_desc") return compareMetricDescending(left.sales, right.sales);
  return right.relevance - left.relevance;
}

/** Applies PriceAI product-domain search, filtering and stable ordering in memory. */
function searchCatalogRows(
  products: Product[],
  searchQuery: ProductSearchQuery,
  liveOffersByProduct?: ReadonlyMap<string, readonly LivePinduoduoOffer[]>,
  liveTaobaoOffersByProduct?: ReadonlyMap<string, readonly LiveTaobaoProductOffer[]>,
  catalogPriceTime?: string,
): ProductSearchRow[] {
  return products
    .map((product, catalogIndex) => ({ product, catalogIndex, relevance: getRelevance(product, searchQuery.query) }))
    .filter(({ relevance }) => !searchQuery.query || relevance >= 0)
    .filter(({ product }) => matchesBrands(product, searchQuery.brands))
    .map(({ product, catalogIndex, relevance }) => getProductMetrics(
      product,
      catalogIndex,
      relevance,
      liveOffersByProduct?.get(product.id) ?? [],
      liveTaobaoOffersByProduct?.get(product.id) ?? [],
      catalogPriceTime,
    ))
    .filter(({ filterLowestPrice }) => hasMetricInRange(filterLowestPrice, searchQuery.minPrice, searchQuery.maxPrice))
    .map(({ row }) => row)
    .filter((row) => searchQuery.minScore === undefined || (row.valueScore !== null && row.valueScore >= searchQuery.minScore))
    .sort((left, right) => compareBySort(left, right, searchQuery.sort) || left.catalogIndex - right.catalogIndex);
}

/** Existing shared entry remains unchanged for home and other callers. */
export function searchCatalog(
  products: Product[], searchQuery: ProductSearchQuery,
  liveOffersByProduct?: ReadonlyMap<string, readonly LivePinduoduoOffer[]>,
  liveTaobaoOffersByProduct?: ReadonlyMap<string, readonly LiveTaobaoProductOffer[]>,
): ProductSearchRow[] {
  return searchCatalogRows(products, searchQuery, liveOffersByProduct, liveTaobaoOffersByProduct);
}

/** Formal /search Catalog price selection only; no new live/SKU/Score/AI rights.
 * now is an evaluation clock, never a fabricated platform observation time. */
export function searchPhoneCatalog(
  products: Product[], searchQuery: ProductSearchQuery,
  liveOffersByProduct?: ReadonlyMap<string, readonly LivePinduoduoOffer[]>,
  liveTaobaoOffersByProduct?: ReadonlyMap<string, readonly LiveTaobaoProductOffer[]>,
): ProductSearchRow[] {
  return searchCatalogRows(products, searchQuery, liveOffersByProduct, liveTaobaoOffersByProduct, new Date().toISOString());
}

/** Backward-compatible keyword-only helper retained for existing callers. */
export function searchProducts(products: Product[], query: string): Product[] {
  return searchCatalog(products, { query, sort: "relevance" }).map((row) => row.product);
}
