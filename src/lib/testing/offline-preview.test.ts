import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const db = vi.hoisted(() => vi.fn(() => { throw new Error("database must not be reached"); }));
vi.mock("@/lib/supabase/client", () => ({ isSupabaseConfigured: () => true, getSupabase: db }));
import { getProducts } from "@/lib/catalog/repository";
import { consumerFixture, boundaryReferences } from "./consumer-fixture";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { isOfflinePreview, assertOnlineDependency } from "./offline-preview";
import { getProductInsight } from "@/lib/ai/product-insight";
import { createCatalogSyncRunner } from "@/lib/catalog-sync/runner";
import { getLivePinduoduoOffers } from "@/lib/search/pinduoduo-live-service";
import { getLiveTaobaoOffers } from "@/lib/search/taobao-live-service";
beforeEach(() => vi.stubGlobal("__priceaiOfflineNetworkGuard", true));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); db.mockClear(); });
describe("offline consumer preview boundary", () => {
  it("does not activate boundary fixtures from their flag alone", () => {
    vi.stubEnv("PRICEAI_OFFLINE_PREVIEW", ""); vi.stubEnv("PRICEAI_OFFLINE_BOUNDARIES", "1");
    expect(consumerFixture()).toHaveLength(2); expect(boundaryReferences().size).toBe(0);
  });
  it("keeps synthetic references separate from five Catalog products and denies production", () => {
    vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("PRICEAI_OFFLINE_PREVIEW", "1"); vi.stubEnv("PRICEAI_OFFLINE_GUARD", "1"); vi.stubEnv("PRICEAI_OFFLINE_BOUNDARIES", "1");
    const products = consumerFixture(); expect(products).toHaveLength(5);
    const refs = [...boundaryReferences().values()].flat(); expect(refs).toHaveLength(6);
    expect(refs.every(r => r.variantId === null && r.variantMatch.status === "insufficient_evidence" && r.title.includes("合成测试"))).toBe(true);
    expect(products.flatMap(p => p.variants.flatMap(v => v.offers)).some(o => o.id.startsWith("synthetic-reference"))).toBe(false);
    vi.stubEnv("NODE_ENV", "production"); expect(boundaryReferences).toThrow(/guarded/);
  });
  it("is off without opt-in and rejects missing process guard", () => {
    vi.stubEnv("PRICEAI_OFFLINE_PREVIEW", ""); expect(isOfflinePreview()).toBe(false);
    vi.stubEnv("PRICEAI_OFFLINE_PREVIEW", "1"); vi.stubEnv("PRICEAI_OFFLINE_GUARD", "");
    expect(isOfflinePreview).toThrow(/guarded/);
  });
  it("denies database/Sync dependencies even for local addresses", () => {
    vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("PRICEAI_OFFLINE_PREVIEW", "1"); vi.stubEnv("PRICEAI_OFFLINE_GUARD", "1");
    expect(assertOnlineDependency).toThrow(/forbids/);
  });
  it("cannot activate just by forging both environment flags", () => {
    vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("PRICEAI_OFFLINE_PREVIEW", "1"); vi.stubEnv("PRICEAI_OFFLINE_GUARD", "1");
    vi.stubGlobal("__priceaiOfflineNetworkGuard", false);
    expect(isOfflinePreview).toThrow(/guarded/);
  });
  it("denies external fetch, raw sockets and UDP before sending", () => {
    const script = `const net=require('net');let n=0;try{new net.Socket().connect(443,'example.invalid')}catch(e){if(e.message==='OFFLINE_EGRESS_DENIED')n++}try{require('dgram').createSocket('udp4')}catch(e){if(e.message==='OFFLINE_EGRESS_DENIED')n++}fetch('https://example.invalid').catch(e=>{if(e.message==='OFFLINE_EGRESS_DENIED')n++;console.log(n)})`;
    const result = spawnSync(process.execPath, ["--require", resolve("scripts/offline-network-guard.cjs"), "-e", script], { encoding: "utf8", env: { NODE_ENV: "test", SystemRoot: process.env.SystemRoot }, timeout: 5000 });
    expect(result.status).toBe(0); expect(result.stdout.trim()).toBe("3");
  });
  it("uses deterministic local inputs before any Catalog IO", async () => {
    vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("PRICEAI_OFFLINE_PREVIEW", "1"); vi.stubEnv("PRICEAI_OFFLINE_GUARD", "1");
    const products = await getProducts();
    expect(products).toHaveLength(2);
    expect(db).not.toHaveBeenCalled();
    expect(products[0].variants).toHaveLength(3);
    expect(products[0].variants[2].offers).toHaveLength(0);
  });
  it("rejects production activation", async () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("PRICEAI_OFFLINE_PREVIEW", "1");
    await expect(getProducts()).rejects.toThrow(/offline preview/i);
  });
  it("does not invoke AI, cache, platform or Sync IO", async () => {
    vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("PRICEAI_OFFLINE_PREVIEW", "1"); vi.stubEnv("PRICEAI_OFFLINE_GUARD", "1");
    const products = await getProducts();
    const cache = { get: vi.fn(), upsert: vi.fn() }, generate = vi.fn();
    const insight = await getProductInsight(products[0], products[0].variants[0], { cache, generate });
    expect(insight.verdict.length).toBeGreaterThan(0);
    expect(cache.get).not.toHaveBeenCalled(); expect(cache.upsert).not.toHaveBeenCalled(); expect(generate).not.toHaveBeenCalled();
    expect((await getLivePinduoduoOffers(products, "iPhone 16 Pro")).size).toBe(0);
    expect((await getLiveTaobaoOffers(products)).size).toBe(0);
    await expect(createCatalogSyncRunner().runCatalogSync({ platform: "mock", query: "fixture", dryRun: false })).rejects.toThrow(/forbids/);
    expect(db).not.toHaveBeenCalled();
  });
});
