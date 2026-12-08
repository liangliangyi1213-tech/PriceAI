import "server-only";

import { selectLiveListingImage } from "@/lib/images/live-listing-image";
import { getPlatformAdapter } from "@/lib/platforms/registry";
import { TaobaoAdapter, type TaobaoPhoneOfferResult } from "@/lib/platforms/taobao-adapter";
import type { PlatformSearchOptions } from "@/lib/platforms/types";
import { createTaobaoIndicators } from "@/lib/platforms/indicator-policy";
import type { Product } from "@/types/catalog";

import type { LiveTaobaoProductOffer } from "./taobao-live-offer";
import { safeTaobaoListingLink } from "./live-listing-link";
import { LiveSourceTimeout, type LiveSourceObserver } from "./live-source-state";

const CACHE_TTL_MS = 600_000;
const DEFAULT_REQUEST_DEADLINE_MS = 8_000;
const MAX_OFFERS_PER_PRODUCT = 5;

type ProductSearchAdapter = {
  searchPhoneOffersForProduct(
    product: Product,
    options?: PlatformSearchOptions,
    requestOptions?: { signal?: AbortSignal },
  ): Promise<TaobaoPhoneOfferResult[]>;
};

export type TaobaoLiveOfferCache = Map<string, { expiresAt: number; offers: LiveTaobaoProductOffer[] }>;

type ServiceOptions = {
  adapter?: ProductSearchAdapter | null;
  cache?: TaobaoLiveOfferCache;
  now?: () => number;
  timeoutMs?: number;
};

function publicOffer(product: Product, result: TaobaoPhoneOfferResult, fetchedAt: string): LiveTaobaoProductOffer | null {
  if (result.match.status !== "matched") return null;
  const offer = result.offer;
  const itemId = offer.itemId.trim();
  const title = offer.title.trim();
  const merchant = offer.shopTitle.trim();
  if (!itemId || !title || !Number.isFinite(offer.salePrice) || offer.salePrice <= 0) return null;
  const promotionPrice = offer.promotionPrice !== null
    && Number.isFinite(offer.promotionPrice)
    && offer.promotionPrice > 0
    ? offer.promotionPrice
    : null;
  const promotionTags = [...new Set(offer.promotionTagList
    .map((tag) => tag.trim().slice(0, 40))
    .filter(Boolean))].slice(0, 5);

  return {
    productId: product.id,
    variantId: null,
    itemId,
    title,
    image: selectLiveListingImage({
      platform: "taobao",
      externalProductId: itemId,
      confirmedProductName: product.name,
      candidates: [offer.pictUrl, offer.smallImages[0]],
    }),
    merchant,
    salePrice: offer.salePrice,
    promotionPrice,
    promotionTags,
    providerIndicators: createTaobaoIndicators(offer),
    productUrl: safeTaobaoListingLink(offer.clickUrl),
    source: "live",
    fetchedAt,
  };
}

function defaultAdapter(): ProductSearchAdapter | null {
  const adapter = getPlatformAdapter("taobao");
  return adapter instanceof TaobaoAdapter ? adapter : null;
}

async function withDeadline<T>(operation: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation(controller.signal),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(new LiveSourceTimeout("Taobao live request deadline exceeded"));
          controller.abort();
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function createLiveTaobaoService(options: ServiceOptions = {}) {
  const cache = options.cache ?? new Map<string, { expiresAt: number; offers: LiveTaobaoProductOffer[] }>();
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs !== undefined && Number.isFinite(options.timeoutMs)
    ? Math.max(1, Math.floor(options.timeoutMs))
    : DEFAULT_REQUEST_DEADLINE_MS;

  return async function getLiveTaobaoOffers(products: readonly Product[], onStatus?: LiveSourceObserver): Promise<Map<string, LiveTaobaoProductOffer[]>> {
    if (!products.length) return new Map();
    const adapter = options.adapter === undefined ? defaultAdapter() : options.adapter;
    if (!adapter) {
      products.forEach((product) => onStatus?.(product.id, "not_configured"));
      return new Map();
    }
    const timestamp = now();
    for (const [key, entry] of cache) {
      if (entry.expiresAt <= timestamp) cache.delete(key);
    }

    const entries = await Promise.all(products.map(async (product) => {
      const cacheKey = `${product.id}:${product.name.normalize("NFKC").trim().toLowerCase()}`;
      const cached = cache.get(cacheKey);
      if (cached) {
        onStatus?.(product.id, cached.offers.length ? "matched" : "no_match");
        return [product.id, cached.offers] as const;
      }
      try {
        const results = await withDeadline(
          (signal) => adapter.searchPhoneOffersForProduct(product, {}, { signal }),
          timeoutMs,
        );
        const seen = new Set<string>();
        const fetchedAt = new Date(now()).toISOString();
        const offers = results.flatMap((result) => {
          const mapped = publicOffer(product, result, fetchedAt);
          if (!mapped || seen.has(mapped.itemId)) return [];
          seen.add(mapped.itemId);
          return [mapped];
        }).slice(0, MAX_OFFERS_PER_PRODUCT);
        cache.set(cacheKey, { offers, expiresAt: now() + CACHE_TTL_MS });
        onStatus?.(product.id, offers.length ? "matched" : "no_match");
        return [product.id, offers] as const;
      } catch (error) {
        // Optional live data must never replace or break the catalog search.
        onStatus?.(product.id, error instanceof LiveSourceTimeout ? "timeout" : "unavailable");
        return [product.id, []] as const;
      }
    }));

    return new Map(entries.filter((entry): entry is readonly [string, LiveTaobaoProductOffer[]] => entry[1].length > 0));
  };
}

export const getLiveTaobaoOffers = createLiveTaobaoService();
