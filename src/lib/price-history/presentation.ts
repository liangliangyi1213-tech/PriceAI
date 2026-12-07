import { calculatePriceHistoryStats } from "./stats";
import type {
  PriceHistoryChartPoint,
  PriceHistoryJudgment,
  PriceHistoryPoint,
  PriceHistoryStats,
  PriceHistoryViewModel,
} from "./types";
import type { OfferProvenanceKind } from "@/lib/catalog/provenance-contract";

function isRenderablePoint(point: PriceHistoryPoint): boolean {
  return Number.isFinite(point.price) && point.price >= 0 && Number.isFinite(Date.parse(point.recordedAt));
}

function formatPrice(price: number): string {
  return `¥${price.toLocaleString("zh-CN")}`;
}

const publicPlatformLabels: Readonly<Record<string, string>> = {
  jd: "京东",
  jingdong: "京东",
  pdd: "拼多多",
  pinduoduo: "拼多多",
  taobao: "淘宝",
  tmall: "天猫",
  京东: "京东",
  拼多多: "拼多多",
  淘宝: "淘宝",
  天猫: "天猫",
};

function historySourceLabel(source: OfferProvenanceKind): string {
  if (source === "mock" || source === "seed") return "演示数据";
  if (source === "platform_sync") return "平台同步记录";
  if (source === "verified_platform") return "已核验平台记录";
  if (source === "live_platform") return "平台实时采集记录";
  if (source === "catalog") return "已收录来源";
  return "来源未确认";
}

function displayPlatform(point: PriceHistoryPoint): string {
  if (point.source === "verified_platform") {
    return publicPlatformLabels[point.platform.trim().toLowerCase()] ?? historySourceLabel(point.source);
  }
  return historySourceLabel(point.source);
}

function provenanceForHistory(points: readonly PriceHistoryPoint[]): PriceHistoryViewModel["provenance"] {
  const sources = new Set(points.map((point) => point.source));
  if (sources.size === 0) return { kind: "unknown", disclosure: null };
  if (sources.size > 1) return { kind: "mixed", disclosure: "包含不同来源的历史记录，非实时平台历史价格。" };
  const source = points[0].source;
  if (source === "mock" || source === "seed") return { kind: "demonstration", disclosure: "演示历史数据，仅用于功能展示，不代表真实平台历史价格走势。" };
  if (source === "platform_sync") return { kind: "platform_sync", disclosure: "平台同步历史记录，非实时平台历史价格。" };
  if (source === "verified_platform") return { kind: "verified_platform", disclosure: "已核验平台历史记录，非实时平台历史价格。" };
  if (source === "live_platform") return { kind: "live_platform", disclosure: "平台实时采集历史记录，仅代表采集时结果，不代表当前实时平台价格。" };
  if (source === "catalog") return { kind: "catalog", disclosure: "已收录历史记录，非实时平台历史价格。" };
  return { kind: "unknown", disclosure: "来源未确认的历史记录，仅供参考，不代表实时平台历史价格。" };
}

export function getPriceHistoryJudgment(
  stats: Pick<PriceHistoryStats, "sampleCount" | "historicalLow" | "historicalHigh" | "currentPriceRangePositionPercent">,
): PriceHistoryJudgment {
  if (!stats.sampleCount) return { kind: "no_history", label: "暂无历史价格数据" };
  if (stats.sampleCount === 1) return { kind: "insufficient_history", label: "历史样本不足" };
  if (stats.historicalLow === null || stats.historicalHigh === null) return { kind: "no_history", label: "暂无历史价格数据" };
  if (stats.historicalLow === stats.historicalHigh) return { kind: "stable", label: "历史价格保持稳定" };

  const position = stats.currentPriceRangePositionPercent;
  if (position === null || !Number.isFinite(position)) return { kind: "insufficient_history", label: "历史样本不足" };
  if (position <= 20) return { kind: "near_low", label: "接近历史低价" };
  if (position < 50) return { kind: "low", label: "价格处于较低区间" };
  if (position <= 80) return { kind: "normal", label: "价格处于正常区间" };
  return { kind: "high", label: "价格处于较高区间" };
}

function buildSummary(stats: PriceHistoryStats, judgment: PriceHistoryJudgment): string {
  if (judgment.kind === "no_history") return "暂无足够的历史价格数据。";
  if (stats.currentPrice === null) return "暂无足够的历史价格数据。";
  if (judgment.kind === "insufficient_history") return `当前价格 ${formatPrice(stats.currentPrice)}，历史样本不足，暂无法判断趋势。`;
  if (judgment.kind === "stable") return `当前价格 ${formatPrice(stats.currentPrice)}，历史价格基本保持一致。`;
  if (judgment.kind === "near_low") return `当前价格 ${formatPrice(stats.currentPrice)}，接近历史最低价。`;
  if (stats.currentPriceDistanceFromLowPercent === null) return `当前价格 ${formatPrice(stats.currentPrice)}，${judgment.label}。`;
  return `当前价格比历史最低价高 ${stats.currentPriceDistanceFromLowPercent}% ，目前${judgment.label}。`;
}

/** Builds sorted, presentation-safe trend data without moving statistics into UI components. */
export function buildPriceHistoryViewModel(history: PriceHistoryPoint[]): PriceHistoryViewModel {
  const validHistory = history.filter(isRenderablePoint).toSorted((left, right) => Date.parse(left.recordedAt) - Date.parse(right.recordedAt));
  const stats = calculatePriceHistoryStats(validHistory);
  const judgment = getPriceHistoryJudgment(stats);
  const lastIndex = validHistory.length - 1;
  const points: PriceHistoryChartPoint[] = validHistory.map((point, index) => ({
    ...point,
    displayPlatform: displayPlatform(point),
    isCurrent: index === lastIndex,
    isHistoricalLow: stats.historicalLow !== null && point.price === stats.historicalLow,
  }));
  return {
    points,
    stats,
    judgment,
    provenance: provenanceForHistory(validHistory),
    summary: buildSummary(stats, judgment),
  };
}
