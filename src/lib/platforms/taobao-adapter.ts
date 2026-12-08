import "server-only";

import { PlatformAuthError, toSafePlatformError } from "./errors";
import { matchTaobaoPhoneOffer, type TaobaoProductMatch } from "./taobao-matching";
import type { LiveTaobaoOffer, TaobaoClient, TaobaoMaterialSearchResponse } from "./taobao-client";
import type { PlatformAdapter, PlatformSearchOptions, PlatformSearchResult, PlatformSearchSort } from "./types";
import { createTaobaoIndicators } from "./indicator-policy";
import type { Product } from "@/types/catalog";
import { catalogProductBrandLabel, normalizeCatalogBrandAliases } from "@/lib/search/catalog-query-match";

function boundedInteger(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(1, Math.floor(value)) : fallback;
}

function sortResults(results: PlatformSearchResult[], sort: PlatformSearchSort | undefined): PlatformSearchResult[] {
  if (sort === "price_asc") return [...results].sort((left, right) => left.price - right.price);
  if (sort === "price_desc") return [...results].sort((left, right) => right.price - left.price);
  return results;
}

/** Maps Taobao's public Alliance fields to the platform boundary, never to a ProductVariant or Offer. */
export function mapTaobaoLiveOffer(offer: LiveTaobaoOffer): PlatformSearchResult {
  return {
    provenance: "live_platform",
    platform: "taobao",
    externalProductId: offer.itemId,
    title: offer.title,
    // zk_final_price is comparable. final_promotion_price remains conditional metadata only.
    price: offer.salePrice,
    originalPrice: offer.reservePrice ?? undefined,
    imageUrl: offer.pictUrl ?? offer.smallImages[0],
    shopName: offer.shopTitle,
    providerIndicators: createTaobaoIndicators(offer),
    productUrl: offer.clickUrl ?? "",
    sourceMetadata: {
      shortTitle: offer.shortTitle,
      brandName: offer.brandName,
      categoryId: offer.categoryId,
      categoryName: offer.categoryName,
      sellerId: offer.sellerId,
      reservePrice: offer.reservePrice,
      salePrice: offer.salePrice,
      promotionPrice: offer.promotionPrice,
      promotionTags: offer.promotionTagList.join(" | ") || null,
      govSubsidyTag: offer.govSubsidy?.tagName ?? null,
      annualVol: offer.annualVol,
    },
  };
}

export type TaobaoPhoneOfferResult = { offer: LiveTaobaoOffer; match: TaobaoProductMatch };
type TaobaoAdapterClient = Pick<TaobaoClient, "searchPhoneGoods"> & Partial<Pick<TaobaoClient, "searchGoods">>;

/** Creates a phone search keyword solely from PriceAI's canonical Product. */
export function createTaobaoPhoneSearchKeyword(product: Product): string {
  const brand = catalogProductBrandLabel(product);
  const hasBrand = normalizeCatalogBrandAliases(product.name).includes(normalizeCatalogBrandAliases(brand));
  return `${hasBrand ? "" : `${brand} `}${product.name.replace(/\s+/g, "")} 手机`;
}

export class TaobaoAdapter implements PlatformAdapter {
  readonly id = "taobao" as const;
  readonly catalogSyncCapability = "product_only" as const;

  constructor(private readonly options: { client: TaobaoAdapterClient | null }) {}

  private async searchLiveOffers(query: string, options: PlatformSearchOptions = {}): Promise<TaobaoMaterialSearchResponse> {
    if (!query.trim()) return { items: [], rawCount: 0 };
    if (!this.options.client?.searchGoods) throw new PlatformAuthError("taobao");
    try {
      return await this.options.client.searchGoods(query, {
        limit: boundedInteger(options.limit, 20),
        page: boundedInteger(options.page, 1),
        startPrice: options.minPrice,
        ...(options.categoryId ? { categoryId: options.categoryId } : {}),
      });
    } catch (error) {
      throw toSafePlatformError("taobao", error);
    }
  }

  async searchProducts(query: string, options: PlatformSearchOptions = {}): Promise<PlatformSearchResult[]> {
    const response = await this.searchLiveOffers(query, options);
    const mapped = response.items
      .map(mapTaobaoLiveOffer)
      .filter((item) => options.minPrice === undefined || item.price >= options.minPrice)
      .filter((item) => options.maxPrice === undefined || item.price <= options.maxPrice);
    return sortResults(mapped, options.sort);
  }

  /** Searches using the PriceAI Product name and returns only strict product-level match outcomes. */
  async searchPhoneOffersForProduct(
    product: Product,
    options: PlatformSearchOptions = {},
    requestOptions: { signal?: AbortSignal; onResponseCounts?: (counts: { rawCount: number; parsedCount: number; parseObservations?: TaobaoMaterialSearchResponse["parseDiagnostics"] }) => void } = {},
  ): Promise<TaobaoPhoneOfferResult[]> {
    if (!this.options.client) throw new PlatformAuthError("taobao");
    try {
      const searchOptions = {
        limit: boundedInteger(options.limit, 20),
        page: boundedInteger(options.page, 1),
        startPrice: options.minPrice,
      };
      const response = requestOptions.signal
        ? await this.options.client.searchPhoneGoods(
          createTaobaoPhoneSearchKeyword(product), searchOptions, { signal: requestOptions.signal },
        )
        : await this.options.client.searchPhoneGoods(createTaobaoPhoneSearchKeyword(product), searchOptions);
      try { requestOptions.onResponseCounts?.({ rawCount: response.rawCount, parsedCount: response.items.length, parseObservations: response.parseDiagnostics }); }
      catch { /* Optional aggregate observer cannot affect product matching. */ }
      return response.items.map((offer) => ({ offer, match: matchTaobaoPhoneOffer(offer, product) }));
    } catch (error) {
      throw toSafePlatformError("taobao", error);
    }
  }
}
