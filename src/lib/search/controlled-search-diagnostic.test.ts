import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { createControlledSearchDiagnostic, issueSearchDiagnosticPermit } from "./controlled-search-diagnostic";
import { createSearchDiagnosticTransport } from "./controlled-search-transport";

const configs = {
  pdd: () => ({ clientId: "offline-fixture", clientSecret: "offline-fixture", pid: "offline-fixture" }),
  taobao: () => ({ appKey: "offline-fixture", appSecret: "offline-fixture", adzoneId: "offline-fixture" }),
};
const envelope = (pdd: boolean) => pdd ? { goods_search_response: { goods_list: [
  { goods_id: "private-1", goods_name: "Apple iPhone 16 Pro 全新手机", min_normal_price: 799900 },
  { goods_id: "private-1", goods_name: "Apple iPhone 16 Pro 全新手机", min_normal_price: 799900 },
  { goods_id: "private-max", goods_name: "Apple iPhone 16 Pro Max 全新手机", min_normal_price: 899900 },
] } } : { tbk_dg_material_optional_upgrade_response: { result_list: { map_data: [
  { item_id: "private-1", title: "Apple iPhone 16 Pro 全新手机", zk_final_price: "7999" },
  { item_id: "private-1", title: "Apple iPhone 16 Pro 全新手机", zk_final_price: "7999" },
  { item_id: "private-multi", title: "iPhone 16 Pro / 16 Pro Max 全新手机", zk_final_price: "8999" },
] } } };
const permit = () => issueSearchDiagnosticPermit({ authorizationConfirmed: true, source: "offline_fixture" });
const fixture = () => vi.fn<typeof fetch>().mockImplementation(async (url) => Response.json(envelope(String(url).includes("pinduoduo"))));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("controlled first-page search diagnostic: no live requests in tests", () => {
  it("is disabled by default; a flag alone or a forged permit cannot read credentials or send HTTP", async () => {
    const realFetch = vi.fn<typeof fetch>(); vi.stubGlobal("fetch", realFetch);
    const credentials = { pdd: vi.fn(configs.pdd), taobao: vi.fn(configs.taobao) };
    expect((await createControlledSearchDiagnostic({ credentials }).run()).status).toBe("disabled");
    expect((await createControlledSearchDiagnostic({ liveEnabled: true, credentials }).run()).status).toBe("authorization_required");
    expect((await createControlledSearchDiagnostic({ liveEnabled: true, credentials }).run({})).status).toBe("authorization_required");
    expect(credentials.pdd).not.toHaveBeenCalled(); expect(credentials.taobao).not.toHaveBeenCalled(); expect(realFetch).not.toHaveBeenCalled();
    const livePermit = issueSearchDiagnosticPermit({ authorizationConfirmed: true, source: "platform_response" });
    expect((await createControlledSearchDiagnostic({ credentials }).run(livePermit)).status).toBe("disabled");
    expect((await createControlledSearchDiagnostic({ source: "offline_fixture", credentials }).run(permit())).status).toBe("disabled");
    expect(realFetch).not.toHaveBeenCalled();
  });
  it("fails closed for invalid runtime source, a real fetch supplied as fixture, and incomplete configuration", async () => {
    const realFetch = vi.fn<typeof fetch>(); vi.stubGlobal("fetch", realFetch);
    const invalidSource = "invalid" as "offline_fixture";
    const invalidPermit = issueSearchDiagnosticPermit({ authorizationConfirmed: true, source: invalidSource });
    expect((await createControlledSearchDiagnostic({ source: invalidSource, fixtureFetch: fixture(), credentials: configs }).run(invalidPermit)).status).toBe("disabled");
    expect((await createControlledSearchDiagnostic({ source: "offline_fixture", fixtureFetch: fetch, credentials: configs }).run(permit())).status).toBe("disabled");
    const transport = fixture();
    const result = await createControlledSearchDiagnostic({ source: "offline_fixture", fixtureFetch: transport,
      credentials: { pdd: () => ({ clientId: "", clientSecret: "", pid: "" }), taobao: () => ({ appKey: "", appSecret: "", adzoneId: "" }) } }).run(permit());
    expect(result.platforms.pdd.status).toBe("not_configured"); expect(result.platforms.taobao.status).toBe("not_configured");
    expect(transport).not.toHaveBeenCalled(); expect(realFetch).not.toHaveBeenCalled();
  });
  it("uses two fixture transports only, preserves reference isolation, returns aggregates and replays cache without new requests", async () => {
    const transport = fixture(); const realFetch = vi.fn<typeof fetch>(); vi.stubGlobal("fetch", realFetch);
    const runner = createControlledSearchDiagnostic({ source: "offline_fixture", fixtureFetch: transport, credentials: configs });
    const authorization = permit();
    const report = await runner.run(authorization);
    expect(report).toMatchObject({ status: "completed", sample: "first_page_only", source: "offline_fixture", cache: "miss", httpRequestsSent: 0, fixtureRequests: 2,
      platforms: { pdd: { status: "matched", coverage: { requests: { rawCandidates: 3, parsedCandidates: 3 }, selection: { productMatched: 2, deduplicated: 1, delivered: 1, referenceDelivered: 1 } } },
        taobao: { status: "matched", coverage: { selection: { delivered: 1, referenceDelivered: 1 }, rejections: { multiple_models: 1 } } } } });
    expect(JSON.stringify(report)).not.toMatch(/private-|7999|https:|offline-fixture|appSecret|signature|goods_sign|"title":/);
    expect(transport).toHaveBeenCalledTimes(2); expect(realFetch).not.toHaveBeenCalled();
    const replay = await runner.run(authorization);
    expect(replay).toMatchObject({ cache: "hit", httpRequestsSent: 0, fixtureRequests: 0,
      platforms: { pdd: { coverage: { requests: { attempted: 0, rawCandidates: null }, selection: { referenceDelivered: 1 } } } } });
    expect(transport).toHaveBeenCalledTimes(2);
  });
  it("does not need or invoke recall, recommendation, SKU detail or production Catalog capabilities", async () => {
    const transport = fixture();
    const result = await createControlledSearchDiagnostic({ source: "offline_fixture", fixtureFetch: transport, credentials: configs }).run(permit());
    expect(result.fixtureRequests).toBe(2);
    const methods = transport.mock.calls.map(([, options]) => { const body = new URLSearchParams(String(options?.body)); return body.get("type") ?? body.get("method"); });
    expect(methods.sort()).toEqual(["pdd.ddk.goods.search", "taobao.tbk.dg.material.optional.upgrade"]);
    for (const [, options] of transport.mock.calls) {
      const body = new URLSearchParams(String(options?.body));
      expect(body.get("page") ?? body.get("page_no")).toBe("1");
      expect(options?.redirect).toBe("error");
    }
  });
  it("rejects expired/reused/wrong-source permits and prevents concurrent execution duplication", async () => {
    let now = 1_000;
    const transport = fixture();
    const options = { source: "offline_fixture" as const, fixtureFetch: transport, credentials: configs, now: () => now };
    const expired = issueSearchDiagnosticPermit({ authorizationConfirmed: true, source: "offline_fixture", now: () => now });
    now += 60_001;
    expect((await createControlledSearchDiagnostic(options).run(expired)).status).toBe("authorization_expired");
    const authorization = issueSearchDiagnosticPermit({ authorizationConfirmed: true, source: "offline_fixture", now: () => now });
    const first = createControlledSearchDiagnostic(options);
    const results = await Promise.all([first.run(authorization), first.run(authorization)]);
    expect(results.map((r) => r.fixtureRequests).sort()).toEqual([0, 2]);
    expect((await createControlledSearchDiagnostic(options).run(authorization)).status).toBe("authorization_used");
    const wrong = issueSearchDiagnosticPermit({ authorizationConfirmed: true, source: "platform_response", now: () => now });
    expect((await createControlledSearchDiagnostic(options).run(wrong)).status).toBe("authorization_required");
    expect(transport).toHaveBeenCalledTimes(2);
  });
  it.each([429, 403, 500])("stops HTTP %s without retry; other platform remains independently usable", async (status) => {
    const transport = vi.fn<typeof fetch>().mockImplementation(async (url) => String(url).includes("pinduoduo")
      ? new Response("private-provider-error", { status }) : Response.json(envelope(false)));
    const result = await createControlledSearchDiagnostic({ source: "offline_fixture", fixtureFetch: transport, credentials: configs }).run(permit());
    expect(result.platforms.pdd.status).toBe(status === 429 ? "rate_limited" : status === 403 ? "permission_denied" : "unavailable");
    expect(result.platforms.taobao.status).toBe("matched");
    expect(transport).toHaveBeenCalledTimes(2); expect(JSON.stringify(result)).not.toContain("private-provider-error");
  });
  it("aborts a stalled HTTP/body operation and does not retry or cancel the other platform", async () => {
    vi.useFakeTimers(); let signal: AbortSignal | undefined;
    const transport = vi.fn<typeof fetch>().mockImplementation(async (url, options) => {
      if (!String(url).includes("pinduoduo")) return Response.json(envelope(false));
      signal = options?.signal as AbortSignal;
      return new Promise(() => {});
    });
    const pending = createControlledSearchDiagnostic({ source: "offline_fixture", fixtureFetch: transport, credentials: configs }).run(permit());
    await vi.advanceTimersByTimeAsync(8_001);
    const report = await pending;
    expect(signal?.aborted).toBe(true); expect(report.platforms.pdd.status).toBe("timeout"); expect(report.platforms.taobao.status).toBe("matched");
    expect(transport).toHaveBeenCalledTimes(2); expect(vi.getTimerCount()).toBe(0);
  });
  it("does not turn redirect/network failure/absent configuration into mock results or another request", async () => {
    const transport = vi.fn<typeof fetch>().mockImplementation(async (url) => {
      if (String(url).includes("pinduoduo")) return new Response(null, { status: 302, headers: { Location: "https://invalid.example" } });
      throw new TypeError("private-network-error");
    });
    const result = await createControlledSearchDiagnostic({ source: "offline_fixture", fixtureFetch: transport, credentials: configs }).run(permit());
    expect(result.platforms.pdd.status).toBe("unavailable"); expect(result.platforms.taobao.status).toBe("unavailable");
    expect(result.page?.platforms.pinduoduo.delivered).toBe(0); expect(result.page?.platforms.taobao.delivered).toBe(0);
    expect(transport).toHaveBeenCalledTimes(2); expect(JSON.stringify(result)).not.toMatch(/private-|invalid.example/);
    const missing = await createControlledSearchDiagnostic({ source: "offline_fixture", fixtureFetch: transport }).run(permit());
    expect(missing.fixtureRequests).toBe(0); expect(missing.platforms.pdd.status).toBe("not_configured");
  });
  it("expires its aggregate-only cache without reusing the permit or restarting requests", async () => {
    let now = 1_000; const transport = fixture();
    const runner = createControlledSearchDiagnostic({ source: "offline_fixture", fixtureFetch: transport, credentials: configs, now: () => now });
    const authorization = issueSearchDiagnosticPermit({ authorizationConfirmed: true, source: "offline_fixture", now: () => now });
    await runner.run(authorization); now += 600_000;
    expect((await runner.run(authorization)).status).toBe("run_closed"); expect(transport).toHaveBeenCalledTimes(2);
  });
  it("aborts during response body reading and never exposes late body results", async () => {
    vi.useFakeTimers(); let signal: AbortSignal | undefined;
    const transport = vi.fn<typeof fetch>().mockImplementation(async (url, init) => {
      if (!String(url).includes("pinduoduo")) return Response.json(envelope(false));
      signal = init?.signal as AbortSignal;
      return { ok: true, json: () => new Promise(() => {}) } as Response;
    });
    const pending = createControlledSearchDiagnostic({ source: "offline_fixture", fixtureFetch: transport, credentials: configs }).run(permit());
    await vi.advanceTimersByTimeAsync(8_001);
    const result = await pending;
    expect(signal?.aborted).toBe(true); expect(result.platforms.pdd.status).toBe("timeout");
    expect(result.platforms.pdd.coverage.requests.rawCandidates).toBeNull(); expect(vi.getTimerCount()).toBe(0);
  });
});

describe("last HTTP boundary budget", () => {
  const pddUrl = "https://gw-api.pinduoduo.com/api/router";
  const tbUrl = "https://eco.taobao.com/router/rest";
  const pddBody = "type=pdd.ddk.goods.search&page=1&page_size=100&keyword=iPhone+16+Pro";
  const tbBody = "method=taobao.tbk.dg.material.optional.upgrade&page_no=1&page_size=20&q=iPhone16Pro+%E6%89%8B%E6%9C%BA";
  it("reserves at most one HTTP per platform atomically and blocks every extra/auxiliary/redirect path before forwarding", async () => {
    const transport = fixture(); const signal = new AbortController().signal;
    const budget = createSearchDiagnosticTransport({ source: "offline_fixture", transport });
    const init = (body: string) => ({ method: "POST", body, signal });
    await expect(budget.fetch(pddUrl, init(pddBody.replace("pdd.ddk.goods.search", "pdd.ddk.goods.recommend.get")))).rejects.toThrow("request_blocked");
    await expect(budget.fetch(pddUrl, init(pddBody.replace("pdd.ddk.goods.search", "pdd.ddk.goods.detail")))).rejects.toThrow("request_blocked");
    await expect(budget.fetch(pddUrl, init(pddBody.replace("pdd.ddk.goods.search", "pdd.goods.cats.get")))).rejects.toThrow("request_blocked");
    await expect(budget.fetch(pddUrl, init(pddBody.replace("page=1", "page=2")))).rejects.toThrow("request_blocked");
    await expect(budget.fetch("https://invalid.example", init(pddBody))).rejects.toThrow("request_blocked");
    await expect(budget.fetch(pddUrl, init(`${pddBody}&page=2`))).rejects.toThrow("request_blocked");
    await Promise.all([budget.fetch(pddUrl, init(pddBody)), budget.fetch(tbUrl, init(tbBody))]);
    await expect(budget.fetch(pddUrl, init(pddBody))).rejects.toThrow("budget_exhausted");
    await expect(budget.fetch(tbUrl, init(tbBody))).rejects.toThrow("budget_exhausted");
    expect(transport).toHaveBeenCalledTimes(2);
    expect(budget.counts()).toEqual({ httpRequestsSent: 0, fixtureRequests: 2, byPlatform: { pdd: 1, taobao: 1 } });
  });
  it("does not forward an already aborted request", async () => {
    const controller = new AbortController(); controller.abort(); const transport = fixture();
    const budget = createSearchDiagnosticTransport({ source: "offline_fixture", transport });
    await expect(budget.fetch(pddUrl, { method: "POST", body: pddBody, signal: controller.signal })).rejects.toThrow("request_cancelled");
    expect(transport).not.toHaveBeenCalled();
  });
});
