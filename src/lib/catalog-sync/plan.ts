import type { PlatformAdapterId, PlatformSearchResult } from "@/lib/platforms/types";
import type { Product } from "@/types/catalog";

import { hasSyncCategoryStrategy, matchPhoneProduct, syncSkuRejection } from "./matching";
import { normalizePlatformSearchResult } from "./normalize";
import type { CatalogSyncPlan } from "./types";

export function createOfferIdentity(platform: string, externalProductId: string, externalVariantId: string | undefined, storage: string | null, color: string | null): string {
  return externalVariantId ? `${platform}:${externalVariantId.trim()}` : `${platform}:${externalProductId.trim()}:${storage ?? "unknown"}:${color ?? "unknown"}`;
}

export function buildCatalogSyncPlan(inputs: PlatformSearchResult[], products: Product[], collectedAt?: string, expectedAdapter?: PlatformAdapterId): CatalogSyncPlan {
  const plan: CatalogSyncPlan = { matchedOffers: [], unmatchedItems: [], ambiguousItems: [], rejectedItems: [], summary: { input: inputs.length, normalized: 0, rejected: 0, matched: 0, unmatched: 0, ambiguous: 0 } };
  for (const input of inputs) {
    const normalized = normalizePlatformSearchResult(input, collectedAt);
    if (!normalized.ok) { plan.rejectedItems.push(normalized.rejection); continue; }
    plan.summary.normalized++;
    if (!products.some(hasSyncCategoryStrategy)) {
      plan.rejectedItems.push({ input, reason: "sync_category_strategy_unavailable" });
      continue;
    }
    if (normalized.value.provenance !== "mock" && normalized.value.provenance !== "live_platform") {
      plan.rejectedItems.push({ input, reason: "来源未通过 Catalog Sync 信任审核。" });
      continue;
    }
    if (expectedAdapter && ((expectedAdapter === "mock") !== (normalized.value.provenance === "mock"))) {
      plan.rejectedItems.push({ input, reason: "适配器身份与数据来源不一致。" });
      continue;
    }
    if (expectedAdapter && expectedAdapter !== "mock" && normalized.value.provenance === "live_platform" && normalized.value.platform !== expectedAdapter) {
      plan.rejectedItems.push({ input, reason: "平台身份与请求适配器不一致。" });
      continue;
    }
    if (normalized.value.provenance === "live_platform" && !normalized.value.externalVariantId) {
      plan.rejectedItems.push({ input, reason: "缺少平台 SKU 标识。" });
      continue;
    }
    const match = matchPhoneProduct(normalized.value, products);
    if (match.status !== "matched") {
      if (match.status === "ambiguous") plan.ambiguousItems.push(normalized.value);
      else plan.unmatchedItems.push(normalized.value);
      continue;
    }
    if (!normalized.value.productUrl || new URL(normalized.value.productUrl).protocol !== "https:") {
      plan.rejectedItems.push({ input, reason: "缺少有效的 HTTPS 商品链接。" });
      continue;
    }
    const skuRejection = syncSkuRejection(normalized.value, match.product, match.variant.id);
    if (skuRejection) { plan.rejectedItems.push({ input, reason: skuRejection }); continue; }
    plan.matchedOffers.push({ normalized: normalized.value, product: match.product, variant: match.variant, productMatch: match.productMatch, variantMatch: match.variantMatch, offerIdentity: createOfferIdentity(normalized.value.platform, normalized.value.externalProductId, normalized.value.externalVariantId ?? undefined, match.variant.storage, match.variant.color) });
  }
  plan.summary.rejected = plan.rejectedItems.length; plan.summary.matched = plan.matchedOffers.length; plan.summary.unmatched = plan.unmatchedItems.length; plan.summary.ambiguous = plan.ambiguousItems.length;
  return plan;
}
