import "server-only";

type Platform = "pdd" | "taobao";
export class DiagnosticTransportError extends Error {
  constructor(readonly code: "request_blocked" | "budget_exhausted" | "request_cancelled") { super(code); }
}

/** Last application HTTP boundary. Reservations happen synchronously before I/O. */
export function createSearchDiagnosticTransport(options: { source: "offline_fixture" | "platform_response"; transport: typeof fetch }) {
  const sent: Record<Platform, number> = { pdd: 0, taobao: 0 };
  const closed: Record<Platform, boolean> = { pdd: false, taobao: false };
  const counts = () => ({ httpRequestsSent: options.source === "platform_response" ? sent.pdd + sent.taobao : 0,
    fixtureRequests: options.source === "offline_fixture" ? sent.pdd + sent.taobao : 0, byPlatform: { ...sent } });
  const guarded: typeof fetch = async (input, init) => {
    const platform: Platform | null = input === "https://gw-api.pinduoduo.com/api/router" ? "pdd"
      : input === "https://eco.taobao.com/router/rest" ? "taobao" : null;
    if (!platform || init?.method !== "POST" || typeof init.body !== "string" || !init.signal) throw new DiagnosticTransportError("request_blocked");
    if (closed[platform] || init.signal.aborted) throw new DiagnosticTransportError("request_cancelled");
    const body = new URLSearchParams(init.body);
    const exact = (key: string, value: string) => body.getAll(key).length === 1 && body.get(key) === value;
    const valid = platform === "pdd"
      ? exact("type", "pdd.ddk.goods.search") && exact("page", "1") && exact("page_size", "100") && exact("keyword", "iPhone 16 Pro")
      : exact("method", "taobao.tbk.dg.material.optional.upgrade") && exact("page_no", "1") && exact("page_size", "20") && exact("q", "iPhone16Pro 手机");
    if (!valid) throw new DiagnosticTransportError("request_blocked");
    if (sent[platform] >= 1 || sent.pdd + sent.taobao >= 2) throw new DiagnosticTransportError("budget_exhausted");
    sent[platform] += 1;
    // Redirects could bypass the application budget: never follow them. Do not
    // forward cookies, authorization headers or arbitrary caller headers.
    return options.transport(input, { method: "POST", body: init.body, signal: init.signal,
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      redirect: "error", credentials: "omit", cache: "no-store" });
  };
  return { fetch: guarded, counts, close: (platform: Platform) => { closed[platform] = true; } };
}
