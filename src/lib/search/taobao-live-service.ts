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
import { prepareLiveTaobaoOffers } from "./taobao-live-presentation";
import { createCoverageReport, emitCoverage, recordResponse, recordTaobaoSelection, type CoverageObserver, type CoverageSource, type ResponseCounts } from "./live-coverage-diagnostics";

const CACHE_TTL_MS = 600_000;
const DEFAULT_REQUEST_DEADLINE_MS = 8_000;
const MAX_OFFERS_PER_PRODUCT = 20;

type ProductSearchAdapter = {
  searchPhoneOffersForProduct(
    product: Product,
    options?: PlatformSearchOptions,
    requestOptions?: { signal?: AbortSignal; onResponseCounts?: (counts: ResponseCounts) => void },
  ): Promise<TaobaoPhoneOfferResult[]>;
};

export type TaobaoLiveOfferCache = Map<string, { expiresAt: number; offers: LiveTaobaoProductOffer[] }>;

type ServiceOptions = {
  adapter?: ProductSearchAdapter | null;
  cache?: TaobaoLiveOfferCache;
  now?: () => number;
  timeoutMs?: number;
  coverage?: CoverageObserver;
  coverageSource?: CoverageSource;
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
      const report = createCoverageReport("taobao", options.coverageSource ?? (options.adapter === undefined ? "platform_response" : "unverified"));
      report.status = "not_configured";
      emitCoverage(report, options.coverage);
      return new Map();
    }
    const timestamp = now();
    for (const [key, entry] of cache) {
      if (entry.expiresAt <= timestamp) cache.delete(key);
    }

    const entries = await Promise.all(products.map(async (product) => {
      const report = createCoverageReport("taobao", options.coverageSource ?? (options.adapter === undefined ? "platform_response" : "unverified"));
      const cacheKey = `${product.id}:${product.name.normalize("NFKC").trim().toLowerCase()}`;
      const cached = cache.get(cacheKey);
      if (cached) {
        report.cache = "hit";
        report.status = cached.offers.length ? "matched" : "no_match";
        report.selection.delivered = report.selection.referenceDelivered = cached.offers.length;
        report.selection.initiallyVisible = Math.min(3, cached.offers.length);
        emitCoverage(report, options.coverage);
        onStatus?.(product.id, cached.offers.length ? "matched" : "no_match");
        return [product.id, cached.offers] as const;
      }
      try {
        report.cache = "miss";
        report.requests.attempted = 1;
        const results = await withDeadline(
          (signal) => adapter.searchPhoneOffersForProduct(product, {}, { signal, onResponseCounts: (counts) => recordResponse(report, counts) }),
          timeoutMs,
        );
        report.requests.succeeded = 1;
        const fetchedAt = new Date(now()).toISOString();
        const eligible = results.flatMap((result) => {
          const mapped = publicOffer(product, result, fetchedAt);
          return mapped ? [mapped] : [];
        });
        const unique = prepareLiveTaobaoOffers(eligible);
        const offers = unique.slice(0, MAX_OFFERS_PER_PRODUCT);
        recordTaobaoSelection(report, results, eligible.length, unique.length);
        report.status = offers.length ? "matched" : "no_match";
        report.selection.delivered = report.selection.referenceDelivered = offers.length;
        report.selection.initiallyVisible = Math.min(3, offers.length);
        emitCoverage(report, options.coverage);
        cache.set(cacheKey, { offers, expiresAt: now() + CACHE_TTL_MS });
        onStatus?.(product.id, offers.length ? "matched" : "no_match");
        return [product.id, offers] as const;
      } catch (error) {
        report.requests.failed = report.requests.attempted - report.requests.succeeded;
        report.status = error instanceof LiveSourceTimeout ? "timeout" : "unavailable";
        emitCoverage(report, options.coverage);
        // Optional live data must never replace or break the catalog search.
        onStatus?.(product.id, error instanceof LiveSourceTimeout ? "timeout" : "unavailable");
        return [product.id, []] as const;
      }
    }));

    return new Map(entries.filter((entry): entry is readonly [string, LiveTaobaoProductOffer[]] => entry[1].length > 0));
  };
}

export const getLiveTaobaoOffers = createLiveTaobaoService();
