import "server-only";

import type { PlatformAdapter, PlatformSearchOptions } from "@/lib/platforms/types";
import type { Product } from "@/types/catalog";
import { PlatformDataNotWritableError } from "@/lib/platforms/errors";

import { buildCatalogSyncPlan } from "./plan";
import type { CatalogSyncPlan, CatalogSyncResult, CatalogSyncWriter } from "./types";

function safeFailure(identity: string): { offerIdentity: string; message: string } { return { offerIdentity: identity, message: "写入商品目录失败。" }; }

export function createCatalogSyncService({ writer, products }: { writer: CatalogSyncWriter; products: Product[] }) {
  return {
    async syncAdapterSearch(adapter: PlatformAdapter, query: string, options: PlatformSearchOptions & { collectedAt?: string } = {}): Promise<CatalogSyncResult> {
      if (adapter.catalogSyncCapability === "product_only") throw new PlatformDataNotWritableError(adapter.id);
      const { collectedAt, ...searchOptions } = options;
      return this.persistPlan(buildCatalogSyncPlan(await adapter.searchProducts(query, searchOptions), products, collectedAt, adapter.id));
    },
    async persistPlan(plan: CatalogSyncPlan): Promise<CatalogSyncResult> {
      let persisted = 0; let snapshotsRecorded = 0;
      const writeFailures: CatalogSyncResult["writeFailures"] = [];
      for (const offer of plan.matchedOffers) {
        // Plans are previews, not write permits. Recheck against authoritative targets.
        const n = offer.normalized;
        const checked = buildCatalogSyncPlan([{
          provenance: n.provenance, platform: n.platform, externalProductId: n.externalProductId,
          externalVariantId: n.externalVariantId ?? undefined, skuEvidence: n.skuEvidence,
          title: n.title, price: n.price, originalPrice: n.originalPrice ?? undefined, shopName: n.shopName,
          rating: n.rating ?? undefined, sales: n.sales ?? undefined,
          imageUrl: n.imageUrl ?? undefined, productUrl: n.productUrl ?? "",
          variantEvidence: n.structuredVariantEvidence?.source === "structured"
            ? { source: "structured", attributes: n.structuredVariantEvidence.attributes } : undefined,
        }], products, n.collectedAt).matchedOffers[0];
        if (!checked || checked.product.id !== offer.product.id || checked.variant.id !== offer.variant.id
          || checked.offerIdentity !== offer.offerIdentity) {
          writeFailures.push(safeFailure(offer.offerIdentity)); continue;
        }
        try { await writer.upsertOffer(checked); persisted++; if ((await writer.recordPriceSnapshotIfNeeded(checked)).recorded) snapshotsRecorded++; }
        catch { writeFailures.push(safeFailure(offer.offerIdentity)); }
      }
      return { plan, persisted, snapshotsRecorded, writeFailures };
    },
  };
}
