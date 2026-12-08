import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { phones } from "@/data/phones";
import { PinduoduoClient, parsePinduoduoSearchResponse } from "@/lib/platforms/pinduoduo-client";
import { createLivePinduoduoService } from "./pinduoduo-live-service";
import { createLiveTaobaoService } from "./taobao-live-service";

const product = phones.find((item) => item.slug === "xiaomi-15")!;
const response = () => parsePinduoduoSearchResponse({ goods_search_response: { goods_list: [{
  goods_id: "fixture", goods_name: "小米15 全新手机", mall_name: "测试店铺", min_normal_price: 500000,
}] } }, new Date("2026-12-08T00:00:00Z"));

describe("live request state and freshness", () => {
  it("PDD observes successful response time, not request start", async () => {
    let now = new Date("2026-12-08T00:00:00Z");
    const client = new PinduoduoClient({ clientId: "fixture", clientSecret: "fixture", pid: "fixture", now: () => now,
      fetcher: vi.fn(async () => { now = new Date("2026-12-08T00:00:05Z"); return Response.json({ goods_search_response: { goods_list: [{ goods_id: "fixture", goods_name: "小米15", min_normal_price: 500000 }] } }); }),
    });
    expect((await client.searchGoods("小米15")).goods[0].fetchedAt.toISOString()).toBe("2026-12-08T00:00:05.000Z");
  });
  it("PDD cache keeps observation time and expires without serving stale results on failure", async () => {
    let now = 0;
    const client = { searchGoods: vi.fn().mockResolvedValue(response()), getRecommendedGoods: vi.fn() };
    const service = createLivePinduoduoService({ client, now: () => now, diagnostic: () => {} });
    const state = vi.fn();
    const first = await service([product], "小米15", state);
    now = 1000;
    const cached = await service([product], "小米15", state);
    expect(cached.get(product.id)?.[0].fetchedAt).toBe(first.get(product.id)?.[0].fetchedAt);
    expect(client.searchGoods).toHaveBeenCalledTimes(1);
    expect(state).toHaveBeenLastCalledWith(product.id, "matched");
    now = 600000; client.searchGoods.mockRejectedValue(new Error("failure"));
    expect((await service([product], "小米15", state)).size).toBe(0);
    expect(state).toHaveBeenLastCalledWith(product.id, "unavailable");
  });
  it.each(["pdd", "taobao"])("%s distinguishes timeout, no match, unavailable and not configured", async (platform) => {
    const run = async (kind: string) => {
      const operation = kind === "timeout" ? vi.fn(() => new Promise<never>(() => {})) : kind === "unavailable"
        ? vi.fn().mockRejectedValue(new Error("private failure")) : vi.fn().mockResolvedValue(platform === "pdd" ? { ...response(), goods: [] } : []);
      const state = vi.fn();
      if (platform === "pdd") {
        const service = createLivePinduoduoService({ client: kind === "not_configured" ? null : { searchGoods: operation, getRecommendedGoods: operation }, diagnostic: () => {}, timeoutMs: 5 });
        expect((await service([product], "小米15", state)).size).toBe(0);
      } else {
        const service = createLiveTaobaoService({ adapter: kind === "not_configured" ? null : { searchPhoneOffersForProduct: operation }, timeoutMs: 5 });
        expect((await service([product], state)).size).toBe(0);
      }
      expect(state).toHaveBeenLastCalledWith(product.id, kind);
    };
    for (const kind of ["timeout", "no_match", "unavailable", "not_configured"]) await run(kind);
  });
  it("Taobao cache does not renew fetchedAt", async () => {
    let now = 0;
    const adapter = { searchPhoneOffersForProduct: vi.fn().mockResolvedValue([{ match: { status: "matched" }, offer: {
      itemId: "fixture", title: "小米15 全新手机", shopTitle: "店铺", salePrice: 5000, promotionPrice: null,
      promotionTagList: [], pictUrl: null, smallImages: [], clickUrl: null, annualVol: null, totalSales: null,
    } }]) };
    const service = createLiveTaobaoService({ adapter, now: () => now });
    const first = await service([product]); now = 1000;
    expect((await service([product])).get(product.id)?.[0].fetchedAt).toBe(first.get(product.id)?.[0].fetchedAt);
    expect(adapter.searchPhoneOffersForProduct).toHaveBeenCalledTimes(1);
    now = 600000; adapter.searchPhoneOffersForProduct.mockRejectedValue(new Error("failure"));
    expect((await service([product])).size).toBe(0);
  });
});
