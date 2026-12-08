import "server-only";
import type { LiveSourceStatus } from "./live-source-state";
import type { PinduoduoSelectionDiagnostics } from "./pinduoduo-live-offer";
import type { TaobaoPhoneOfferResult } from "@/lib/platforms/taobao-adapter";
import type { LiveTaobaoProductOffer } from "./taobao-live-offer";
import { prepareLiveTaobaoOffers } from "./taobao-live-presentation";

export type CoverageSource = "platform_response" | "offline_fixture" | "unverified";
type Count = number | null;
export type LiveCoverageReport = {
  event: "live_search_coverage";
  platform: "taobao" | "pinduoduo";
  source: CoverageSource;
  status: LiveSourceStatus;
  cache: "hit" | "miss" | "not_applicable";
  requestScope: "reference_search_and_recommend";
  /** Response rows actually received, NOT the provider's estimated total hits. */
  requests: { attempted: number; succeeded: number; failed: number; rawCandidates: Count; parsedCandidates: Count };
  /** Overlapping missing-field observations; do not sum as exclusive rejects. */
  parseObservations: Record<"missing_identity" | "missing_title" | "invalid_price" | "invalid_record", Count>;
  selection: { inputPairs: Count; productMatched: Count; eligible: Count; deduplicated: Count;
    delivered: number; referenceDelivered: number; initiallyVisible: number };
  /** Exclusive Product rejection counters; null means not independently measured. */
  rejections: Record<"category" | "brand" | "accessory" | "non_retail_model" | "replacement_part" | "model" | "suffix" | "multiple_models" | "query" | "missing_product_evidence" | "other" | "invalid_price" | "invalid_identity", Count>;
  /** Overlapping Variant observations, NOT Product/reference-price rejection counts. */
  variantObservations: Record<"storage_conflict" | "color_conflict" | "region_conflict" | "condition_conflict" | "ambiguous" | "insufficient_evidence", Count>;
  /** Parsed/selection-input rows missing optional fields, NOT rejection counts. */
  missingOptional: { image: Count; shop: Count; link: Count };
  losses: { stage: "parse" | "pool_limit" | "product_match" | "validation" | "duplicate" | "delivery_limit"; count: number; unit: "response_rows" | "candidate_product_pairs" }[];
};
export type CoverageObserver = (report: LiveCoverageReport) => void;
export type ResponseCounts = { rawCount: number; parsedCount: number; parseObservations?: Partial<Record<keyof LiveCoverageReport["parseObservations"], number>> };

export function createCoverageReport(platform: LiveCoverageReport["platform"], source: CoverageSource): LiveCoverageReport {
  return { event: "live_search_coverage", platform, source, status: "no_match", cache: "not_applicable", requestScope: "reference_search_and_recommend",
    requests: { attempted: 0, succeeded: 0, failed: 0, rawCandidates: null, parsedCandidates: null },
    parseObservations: { missing_identity: null, missing_title: null, invalid_price: null, invalid_record: null },
    selection: { inputPairs: null, productMatched: null, eligible: null, deduplicated: null, delivered: 0, referenceDelivered: 0, initiallyVisible: 0 },
    rejections: { category: null, brand: null, accessory: null, non_retail_model: null, replacement_part: null, model: null,
      suffix: null, multiple_models: null, query: null, missing_product_evidence: null, other: null, invalid_price: null, invalid_identity: null },
    variantObservations: { storage_conflict: null, color_conflict: null, region_conflict: null, condition_conflict: null, ambiguous: null, insufficient_evidence: null },
    missingOptional: { image: null, shop: null, link: null }, losses: [] };
}

export function recordResponse(report: LiveCoverageReport, counts: ResponseCounts): void {
  report.requests.rawCandidates = (report.requests.rawCandidates ?? 0) + counts.rawCount;
  report.requests.parsedCandidates = (report.requests.parsedCandidates ?? 0) + counts.parsedCount;
  for (const key of Object.keys(report.parseObservations) as (keyof LiveCoverageReport["parseObservations"])[]) {
    const count = counts.parseObservations?.[key];
    if (count !== undefined) report.parseObservations[key] = (report.parseObservations[key] ?? 0) + count;
  }
}

const taobaoReasons: Record<string, keyof LiveCoverageReport["rejections"]> = {
  "当前仅支持手机商品严格匹配。": "category",
  "商品标题表明其为配件，不能作为手机商品匹配。": "accessory",
  "商品品牌与目标商品不一致。": "brand",
  "商品型号与目标商品不一致。": "model",
  "商品标题包含冲突型号。": "model",
  "商品标题同时包含多个型号，无法严格确认同款。": "multiple_models",
};

/** Maps existing outcomes only; never reruns or weakens the matcher. */
export function recordTaobaoSelection(report: LiveCoverageReport, results: readonly TaobaoPhoneOfferResult[], eligible: number, unique: number): void {
  for (const key of ["category", "accessory", "brand", "model", "multiple_models", "other"] as const) report.rejections[key] = 0;
  for (const { match } of results) if (match.status !== "matched") {
    const reason = taobaoReasons[match.reason] ?? "other";
    report.rejections[reason] = (report.rejections[reason] ?? 0) + 1;
  }
  const matched = results.filter((r) => r.match.status === "matched").length;
  Object.assign(report.selection, { inputPairs: results.length, productMatched: matched, eligible, deduplicated: unique });
  // Public mapping validates ID/title/price together; do not invent a finer reason.
  report.rejections.invalid_identity = null;
  report.missingOptional = { image: results.filter(({ offer }) => !offer.pictUrl && !offer.smallImages.length).length,
    shop: results.filter(({ offer }) => !offer.shopTitle.trim()).length, link: results.filter(({ offer }) => !offer.clickUrl).length };
}

export function recordPinduoduoSelection(report: LiveCoverageReport, d: PinduoduoSelectionDiagnostics): void {
  Object.assign(report.selection, { inputPairs: d.candidatePairCount, productMatched: d.eligibleCount + d.invalidPriceCount + d.invalidIdentityCount,
    eligible: d.eligibleCount, deduplicated: d.deduplicatedCount });
  Object.assign(report.rejections, { accessory: d.accessoryKeywordPairCount, non_retail_model: d.nonRetailModelPairCount,
    replacement_part: d.replacementPartPairCount, model: d.modelMismatchPairCount, suffix: d.suffixMismatchPairCount,
    query: d.queryMismatchPairCount + d.emptyQueryPairCount, missing_product_evidence: d.missingPhoneEvidencePairCount,
    invalid_price: d.invalidPriceCount, invalid_identity: d.invalidIdentityCount,
    other: d.unrelatedPairCount - d.modelMismatchPairCount - d.suffixMismatchPairCount - d.queryMismatchPairCount - d.emptyQueryPairCount - d.missingPhoneEvidencePairCount });
  Object.assign(report.variantObservations, { storage_conflict: d.variantStorageMismatchCount, color_conflict: d.variantColorMismatchCount,
    region_conflict: d.variantRegionMismatchCount, condition_conflict: d.variantConditionMismatchCount,
    ambiguous: d.variantAmbiguousMatchCount, insufficient_evidence: d.variantInsufficientEvidenceCount });
}

/** No query, ID, title, URL, provider text or exception can enter this payload. */
export function emitCoverage(report: LiveCoverageReport, observer?: CoverageObserver): void {
  const losses: LiveCoverageReport["losses"] = [];
  const loss = (stage: LiveCoverageReport["losses"][number]["stage"], before: Count, after: Count, unit: LiveCoverageReport["losses"][number]["unit"]) => {
    if (before !== null && after !== null && before > after) losses.push({ stage, count: before - after, unit });
  };
  loss("parse", report.requests.rawCandidates, report.requests.parsedCandidates, "response_rows");
  loss("product_match", report.selection.inputPairs, report.selection.productMatched, "candidate_product_pairs");
  loss("validation", report.selection.productMatched, report.selection.eligible, "candidate_product_pairs");
  loss("duplicate", report.selection.eligible, report.selection.deduplicated, "candidate_product_pairs");
  if (report.status === "matched" || report.status === "no_match") loss("delivery_limit", report.selection.deduplicated, report.selection.delivered, "candidate_product_pairs");
  // Pool loss is explicitly recorded by the PDD caller in response-row units.
  report.losses = [...report.losses.filter((entry) => entry.stage === "pool_limit"), ...losses];
  try { (observer ?? ((value) => console.info("[live-coverage]", JSON.stringify(value))))(structuredClone(report)); }
  catch { /* Optional observability must never break consumer results. */ }
}

/** Count only rows actually selected by the page, after Catalog filters/sort. */
export function summarizeLivePageCoverage(rows: readonly {
  livePinduoduoOffers: readonly { variantId: string | null }[];
  liveTaobaoOffers: readonly LiveTaobaoProductOffer[];
}[], source: CoverageSource) {
  const count = (lists: readonly (readonly { variantId: string | null }[])[]) => ({
    delivered: lists.reduce((sum, offers) => sum + offers.length, 0),
    referenceDelivered: lists.reduce((sum, offers) => sum + offers.filter((o) => o.variantId === null).length, 0),
    initiallyVisible: lists.reduce((sum, offers) => sum + Math.min(3, offers.length), 0),
    expandable: lists.reduce((sum, offers) => sum + Math.max(0, offers.length - 3), 0),
  });
  return { event: "live_search_page_coverage" as const, source, products: rows.length, platforms: {
    pinduoduo: count(rows.map((row) => row.livePinduoduoOffers)),
    taobao: count(rows.map((row) => prepareLiveTaobaoOffers(row.liveTaobaoOffers))),
  } };
}

export function logLivePageCoverage(rows: Parameters<typeof summarizeLivePageCoverage>[0], source: CoverageSource): void {
  try { console.info("[live-coverage]", JSON.stringify(summarizeLivePageCoverage(rows, source))); }
  catch { /* Diagnostic logging is optional, never a page dependency. */ }
}
