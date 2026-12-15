import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only",()=>({}));
import { phones } from "@/data/phones";
import { MockPlatformAdapter } from "@/lib/platforms/mock-platform-adapter";
import { buildCatalogSyncPlan } from "./plan";
import { createCatalogSyncService } from "./service";
import { createCatalogSyncRunner } from "./runner";
import { searchCategoryRegistry } from "@/lib/search/category-context";
import type { PlatformSearchResult } from "@/lib/platforms/types";
afterEach(()=>vi.restoreAllMocks());
async function fixture() { return (await new MockPlatformAdapter(phones).searchProducts(phones[0].name))[0]; }
async function complete(): Promise<PlatformSearchResult> {
  const input = { ...await fixture(), provenance: "live_platform" as const };
  const identity = { platform: input.platform, externalProductId: input.externalProductId, externalSkuId: input.externalVariantId! };
  return { ...input, skuEvidence: { source: "structured", identity,
    attributes: { model: phones[0].name, storage: "256GB", color: "黑色", region: "国行", condition: "全新" },
    price: { ...identity, amount: input.price, currency: "CNY", kind: "unconditional" } } };
}
describe("Sync category/full SKU contract",()=>{
  it("does not turn attribute matching plus an ID into a real SKU write",async()=>{
    const input={...await fixture(),provenance:"live_platform" as const};
    expect(buildCatalogSyncPlan([input],phones).matchedOffers).toHaveLength(0);
  });
  it("refuses missing category sync strategy without breaking mock identity",async()=>{
    const input=await fixture(), old=searchCategoryRegistry.phones.capabilities;
    expect(buildCatalogSyncPlan([input],phones).matchedOffers.length).toBe(1);
    try { searchCategoryRegistry.phones.capabilities={...old,catalogSyncPolicy:null};
      expect(buildCatalogSyncPlan([input],phones).matchedOffers).toHaveLength(0);
    } finally { searchCategoryRegistry.phones.capabilities=old; }
  });
  it("blocks direct product_only service use before any request or write",async()=>{
    const searchProducts=vi.fn(),writer={upsertOffer:vi.fn(),recordPriceSnapshotIfNeeded:vi.fn()};
    const service=createCatalogSyncService({products:phones,writer});
    await expect(service.syncAdapterSearch({id:"pdd",catalogSyncCapability:"product_only",searchProducts},"fixture")).rejects.toThrow();
    expect(searchProducts).not.toHaveBeenCalled(); expect(writer.upsertOffer).not.toHaveBeenCalled();
  });
  it("accepts complete synthetic supplier evidence only as an offline contract proof", async () => {
    const plan = buildCatalogSyncPlan([await complete()], phones);
    expect(plan.matchedOffers).toHaveLength(1);
    expect(plan.matchedOffers[0].variant.id).toBe(phones[0].variants[0].id);
  });
  it.each(["model", "storage", "color", "region", "condition"] as const)("rejects missing %s even with one Catalog variant", async (key) => {
    const input = await complete();
    delete input.skuEvidence!.attributes[key];
    const plan = buildCatalogSyncPlan([input], [{ ...phones[0], variants: [phones[0].variants[0]] }]);
    expect(plan.matchedOffers).toHaveLength(0);
    expect(plan.rejectedItems[0].reason).toBe("sync_sku_incomplete_attributes");
  });
  it.each(["conditional", "product_reference"] as const)("rejects %s supplier price", async (kind) => {
    const input = await complete(); input.skuEvidence!.price!.kind = kind;
    expect(buildCatalogSyncPlan([input], phones).rejectedItems[0].reason).toBe("sync_sku_unconditional_sku_price_required");
  });
  it.each(["platform", "externalProductId", "externalSkuId"] as const)("rejects offer/evidence %s mismatch", async (key) => {
    const input = await complete();
    input.skuEvidence!.identity![key] = "different";
    input.skuEvidence!.price![key] = "different";
    expect(buildCatalogSyncPlan([input], phones).rejectedItems[0].reason).toBe("sync_sku_offer_identity_mismatch");
  });
  it("rejects price bound to another SKU and changed amount", async () => {
    const input = await complete(); input.skuEvidence!.price!.externalSkuId = "other";
    expect(buildCatalogSyncPlan([input], phones).rejectedItems[0].reason).toBe("sync_sku_price_identity_mismatch");
    const changed = await complete(); changed.price++;
    expect(buildCatalogSyncPlan([changed], phones).rejectedItems[0].reason).toBe("sync_sku_offer_identity_mismatch");
  });
  it("rejects title-only and conflicting model suffix", async () => {
    const input = await complete(); input.skuEvidence!.source = "title_only";
    expect(buildCatalogSyncPlan([input], phones).rejectedItems[0].reason).toBe("sync_sku_structured_required");
    input.skuEvidence!.source = "structured"; input.skuEvidence!.attributes.model += " Max";
    expect(buildCatalogSyncPlan([input], phones).rejectedItems[0].reason).toBe("sync_sku_product_conflict");
  });
  it.each(["clothing", "unregistered"])("does not run phone strategy for %s", async (category) => {
    const product = { ...phones[0], category } as unknown as typeof phones[number];
    expect(buildCatalogSyncPlan([await complete()], [product]).rejectedItems[0].reason).toBe("sync_category_strategy_unavailable");
  });
  it("revalidates mutated preview before writing and preserves valid mock provenance", async () => {
    const writer = { upsertOffer: vi.fn(), recordPriceSnapshotIfNeeded: vi.fn().mockResolvedValue({recorded: true}) };
    const service = createCatalogSyncService({ products: phones, writer });
    const plan = buildCatalogSyncPlan([await complete()], phones);
    plan.matchedOffers[0].normalized.price++;
    expect((await service.persistPlan(plan)).persisted).toBe(0);
    expect(writer.upsertOffer).not.toHaveBeenCalled();
    const mockPlan = buildCatalogSyncPlan([await fixture()], phones);
    expect((await service.persistPlan(mockPlan)).persisted).toBe(1);
    expect(writer.upsertOffer.mock.calls[0][0].normalized.provenance).toBe("mock");
  });
  it.each([true, false])("dry-run exposes full SKU admission/rejection without writes (complete=%s)", async (full) => {
    const input = full ? await complete() : { ...await fixture(), provenance: "live_platform" as const };
    const writer = { upsertOffer: vi.fn(), recordPriceSnapshotIfNeeded: vi.fn() };
    const runRepository = {
      createCatalogSyncRun: vi.fn().mockResolvedValue({ id: "offline-run", startedAt: "2026-12-15T00:00:00Z" }),
      completeCatalogSyncRun: vi.fn(), failCatalogSyncRun: vi.fn(),
    };
    const searchProducts = vi.fn().mockResolvedValue([input]);
    const runner = createCatalogSyncRunner({ products: phones, writer, runRepository,
      getAdapter: () => ({ id: input.platform, catalogSyncCapability: "full_offer", searchProducts }) });
    const result = await runner.runCatalogSync({ platform: input.platform, query: "offline fixture", dryRun: true });
    expect(result.preview.matchedCount).toBe(full ? 1 : 0);
    if (!full) expect(result.preview.rejectedItems[0].reason).toBe("sync_sku_structured_required");
    expect(searchProducts).toHaveBeenCalledOnce();
    expect(writer.upsertOffer).not.toHaveBeenCalled();
    expect(writer.recordPriceSnapshotIfNeeded).not.toHaveBeenCalled();
  });
});
