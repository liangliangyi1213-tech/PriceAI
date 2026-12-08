/** Request-scoped observations. No state is inferred from an empty offer array. */
export type LiveSourceStatus = "matched" | "no_match" | "timeout" | "unavailable" | "not_configured";
export type LiveSourceObserver = (productId: string, status: LiveSourceStatus) => void;
export class LiveSourceTimeout extends Error {}

export function liveSourceStatusText(platform: string, status: LiveSourceStatus | undefined): string | null {
  const labels: Record<Exclude<LiveSourceStatus, "matched">, string> = {
    no_match: "暂无符合条件的商品", timeout: "请求超时，请稍后再试", unavailable: "平台暂不可用", not_configured: "平台未配置或未启用",
  };
  return status && status !== "matched" ? `${platform}：${labels[status]}` : null;
}
