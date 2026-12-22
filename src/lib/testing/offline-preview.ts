/** Server opt-in only. The dedicated launcher provides the process egress guard. */
export function isOfflinePreview(): boolean {
  if (process.env.PRICEAI_OFFLINE_PREVIEW !== "1") return false;
  if (!["development", "test"].includes(process.env.NODE_ENV ?? "") || process.env.PRICEAI_OFFLINE_GUARD !== "1"
    || (globalThis as typeof globalThis & { __priceaiOfflineNetworkGuard?: unknown }).__priceaiOfflineNetworkGuard !== true) {
    throw new Error("Offline preview requires a guarded local development/test process");
  }
  return true;
}

export function assertOnlineDependency(): void {
  if (isOfflinePreview()) throw new Error("Offline preview forbids external dependencies and writes");
}
