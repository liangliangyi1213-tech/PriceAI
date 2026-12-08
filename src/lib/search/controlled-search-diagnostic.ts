import "server-only";
import { phones } from "@/data/phones";
import { PinduoduoClient } from "@/lib/platforms/pinduoduo-client";
import { TaobaoClient } from "@/lib/platforms/taobao-client";
import { TaobaoAdapter } from "@/lib/platforms/taobao-adapter";
import { PlatformAuthError, PlatformRateLimitError } from "@/lib/platforms/errors";
import { selectLivePinduoduoOffersWithDiagnostics, type LivePinduoduoOffer } from "./pinduoduo-live-offer";
import type { LiveTaobaoProductOffer } from "./taobao-live-offer";
import { toLiveTaobaoProductOffer } from "./taobao-live-mapping";
import { prepareLiveTaobaoOffers } from "./taobao-live-presentation";
import { createCoverageReport, emitCoverage, recordResponse, recordPinduoduoSelection, recordTaobaoSelection, summarizeLivePageCoverage, type LiveCoverageReport } from "./live-coverage-diagnostics";
import { createSearchDiagnosticTransport, DiagnosticTransportError } from "./controlled-search-transport";

type Source = "offline_fixture" | "platform_response";
type Platform = "pdd" | "taobao";
const permits = new WeakMap<object, { source: Source; expiresAt: number; used: boolean }>();

/** Trusted server-side operator acknowledgement, not proof of platform rights.
 * No route, environment switch or serialized request can mint/use this object. */
export function issueSearchDiagnosticPermit(options: { authorizationConfirmed: boolean; source: Source; now?: () => number }): object {
  const token = Object.freeze({});
  const issuedAt = (options.now ?? Date.now)();
  if (options.authorizationConfirmed === true && (options.source === "offline_fixture" || options.source === "platform_response") && Number.isFinite(issuedAt)) {
    permits.set(token, { source: options.source, expiresAt: issuedAt + 60_000, used: false });
  }
  return token;
}

type PddConfig = Omit<ConstructorParameters<typeof PinduoduoClient>[0], "fetcher" | "now">;
type TaobaoConfig = Omit<ConstructorParameters<typeof TaobaoClient>[0], "fetcher" | "now">;
type Options = {
  source?: Source;
  liveEnabled?: boolean;
  /** Offline transport is mandatory in fixture mode; never falls back to fetch. */
  fixtureFetch?: typeof fetch;
  /** Lazy trusted configuration only. No env/config/credential loader is built in. */
  credentials?: { pdd?: () => PddConfig | null; taobao?: () => TaobaoConfig | null };
  now?: () => number;
};
type Status = "not_configured" | "matched" | "no_match" | "timeout" | "rate_limited" | "permission_denied" | "unavailable" | "request_blocked" | "budget_exhausted";
type PlatformReport = { status: Status; httpRequestsSent: number; fixtureRequests: number; coverage: LiveCoverageReport };
type Result = { status: "completed" | "disabled" | "authorization_required" | "authorization_expired" | "authorization_used" | "run_closed";
  sample: "first_page_only"; source: Source; cache: "miss" | "hit"; httpRequestsSent: number; fixtureRequests: number;
  platforms: Record<Platform, PlatformReport>;
  /** Single local target, without production Catalog or consumer filters. */
  page: ReturnType<typeof summarizeLivePageCoverage> | null };
class Deadline extends Error {}

// Local matching context only. Never load repository data or pass demo Offers
// into a price/Score/AI calculation. Nothing from this object enters the report.
const original = phones.find((product) => product.slug === "apple-iphone-16-pro")!;
const target = { ...original, variants: original.variants.map((v) => ({ ...v, offers: [] })) };

function empty(source: Source): Result {
  const platform = (name: Platform): PlatformReport => ({ status: "not_configured", httpRequestsSent: 0, fixtureRequests: 0,
    coverage: createCoverageReport(name === "pdd" ? "pinduoduo" : "taobao", source) });
  return { status: "disabled", sample: "first_page_only", source, cache: "miss", httpRequestsSent: 0, fixtureRequests: 0,
    platforms: { pdd: platform("pdd"), taobao: platform("taobao") }, page: null };
}

/** Independent, single-use first-page sampler. It never imports the production
 * live services/registry, starts recall/recommendation, or returns raw listings. */
export function createControlledSearchDiagnostic(options: Options = {}) {
  const source: Source = options.source === "offline_fixture" ? "offline_fixture" : "platform_response";
  const now = options.now ?? Date.now;
  let active: Promise<Result> | undefined;
  let completedAt = 0;

  const replay = (saved: Result): Result => {
    const result = structuredClone(saved);
    result.cache = "hit"; result.httpRequestsSent = result.fixtureRequests = 0;
    for (const name of ["pdd", "taobao"] as const) {
      const entry = result.platforms[name];
      entry.httpRequestsSent = entry.fixtureRequests = 0;
      const previous = entry.coverage;
      entry.coverage = createCoverageReport(previous.platform, source);
      entry.coverage.cache = "hit"; entry.coverage.status = previous.status;
      entry.coverage.selection.delivered = previous.selection.delivered;
      entry.coverage.selection.referenceDelivered = previous.selection.referenceDelivered;
      entry.coverage.selection.initiallyVisible = previous.selection.initiallyVisible;
    }
    return result;
  };

  return { async run(authorization?: object): Promise<Result> {
    // Even a valid permit cannot override the default live kill switch.
    if ((source === "platform_response" && options.liveEnabled !== true) || (source === "offline_fixture" && (!options.fixtureFetch || options.fixtureFetch === fetch))) return empty(source);
    const authorizationState = authorization && permits.get(authorization);
    const denied = empty(source);
    if (!authorizationState || authorizationState.source !== source) { denied.status = "authorization_required"; return denied; }
    // Cached diagnostic summaries are not another execution; no credentials are
    // re-read and all new-request / raw-response counters are reset on replay.
    if (active) {
      const saved = await active;
      if (now() - completedAt >= 600_000) { denied.status = "run_closed"; return denied; }
      return replay(saved);
    }
    if (authorizationState.used) { denied.status = "authorization_used"; return denied; }
    if (now() >= authorizationState.expiresAt) { denied.status = "authorization_expired"; return denied; }
    authorizationState.used = true; // synchronous consumption before any await

    active = (async () => {
      const result = empty(source); result.status = "completed";
      const budget = createSearchDiagnosticTransport({ source, transport: source === "offline_fixture" ? options.fixtureFetch! : fetch });
      const pddOffers: LivePinduoduoOffer[] = [];
      const tbOffers: LiveTaobaoProductOffer[] = [];
      await Promise.all((["pdd", "taobao"] as const).map(async (platform) => {
        const entry = result.platforms[platform]; const report = entry.coverage; report.cache = "miss";
        const controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const operation = async () => {
            if (platform === "pdd") {
              const config = options.credentials?.pdd?.();
              if (!config || ![config.clientId, config.clientSecret, config.pid].every((v) => typeof v === "string" && v.trim())) return;
              const client = new PinduoduoClient({ clientId: config.clientId, clientSecret: config.clientSecret, pid: config.pid, fetcher: budget.fetch });
              report.requests.attempted = 1;
              const response = await client.searchGoods("iPhone 16 Pro", { limit: 100, page: 1 }, { signal: controller.signal });
              report.requests.succeeded = 1;
              recordResponse(report, { rawCount: response.rawCount, parsedCount: response.goods.length, parseObservations: {
                missing_identity: response.parseDiagnostics.missingGoodsIdCount, missing_title: response.parseDiagnostics.missingNameCount, invalid_price: response.parseDiagnostics.missingNormalPriceCount,
              } });
              const selected = selectLivePinduoduoOffersWithDiagnostics([target], "iPhone 16 Pro", response.goods, 20);
              recordPinduoduoSelection(report, selected.diagnostics);
              report.missingOptional = { image: response.goods.filter((g) => !g.goodsImageUrl && !g.goodsThumbnailUrl).length, shop: response.goods.filter((g) => !g.mallName?.trim()).length, link: null };
              pddOffers.push(...selected.offers.get(target.id) ?? []);
              report.selection.delivered = selected.diagnostics.selectedCount;
              report.selection.referenceDelivered = pddOffers.filter((o) => o.variantId === null).length;
            } else {
              const config = options.credentials?.taobao?.();
              if (!config || ![config.appKey, config.appSecret, config.adzoneId].every((v) => typeof v === "string" && v.trim())) return;
              const client = new TaobaoClient({ appKey: config.appKey, appSecret: config.appSecret, adzoneId: config.adzoneId, fetcher: budget.fetch });
              report.requests.attempted = 1;
              const results = await new TaobaoAdapter({ client }).searchPhoneOffersForProduct(target, { limit: 20, page: 1 }, { signal: controller.signal,
                onResponseCounts: (counts) => recordResponse(report, counts) });
              report.requests.succeeded = 1;
              const observed = new Date(now()).toISOString();
              const eligible = results.flatMap((r) => { const offer = toLiveTaobaoProductOffer(target, r, observed); return offer ? [offer] : []; });
              const unique = prepareLiveTaobaoOffers(eligible);
              tbOffers.push(...unique.slice(0, 20));
              recordTaobaoSelection(report, results, eligible.length, unique.length);
              report.selection.delivered = report.selection.referenceDelivered = tbOffers.length;
            }
            report.selection.initiallyVisible = Math.min(3, report.selection.delivered);
            entry.status = report.selection.delivered ? "matched" : "no_match";
          };
          await Promise.race([operation(), new Promise<never>((_, reject) => {
            timer = setTimeout(() => { controller.abort(); reject(new Deadline()); }, 8_000);
          })]);
          report.status = entry.status === "not_configured" ? "not_configured" : report.selection.delivered ? "matched" : "no_match";
        } catch (error) {
          entry.status = error instanceof Deadline || controller.signal.aborted ? "timeout"
            : error instanceof PlatformRateLimitError ? "rate_limited"
              : error instanceof PlatformAuthError ? "permission_denied"
                : error instanceof DiagnosticTransportError && error.code !== "request_cancelled" ? error.code : "unavailable";
          report.status = entry.status === "timeout" ? "timeout" : "unavailable";
          report.requests.failed = report.requests.attempted - report.requests.succeeded;
        } finally {
          if (timer) clearTimeout(timer);
          budget.close(platform);
          const sent = budget.counts().byPlatform[platform];
          entry.httpRequestsSent = source === "platform_response" ? sent : 0;
          entry.fixtureRequests = source === "offline_fixture" ? sent : 0;
          // Reuse the aggregator but never log raw errors or emit a global log.
          emitCoverage(report, () => {});
        }
      }));
      result.httpRequestsSent = budget.counts().httpRequestsSent;
      result.fixtureRequests = budget.counts().fixtureRequests;
      result.page = summarizeLivePageCoverage([{ livePinduoduoOffers: pddOffers, liveTaobaoOffers: tbOffers }], source);
      completedAt = now();
      return structuredClone(result);
    })();
    return active;
  } };
}
