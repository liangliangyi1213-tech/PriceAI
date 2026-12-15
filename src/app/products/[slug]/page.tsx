import { notFound } from "next/navigation";
import { CompareToggleButton } from "@/components/compare/compare-selection";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { PriceHistoryPanel } from "@/components/price-history/price-history-panel";
import { PlatformOffers } from "@/components/product/platform-offers";
import { ProductDecisionHero } from "@/components/product/product-decision-hero";
import { ProductInsightPanel } from "@/components/product/product-insight-panel";
import { ProductSpecifications } from "@/components/product/product-specifications";
import { getProductInsight } from "@/lib/ai/product-insight";
import { getProductBySlug } from "@/lib/catalog/repository";
import { resolveCatalogImageForProduct } from "@/lib/catalog-images/service";
import { getVariantPriceHistoryViewModel } from "@/lib/price-history/service";
import { hasDemonstrationCatalogOffers } from "@/lib/pricing/offer-provenance";
import { scoreCatalogVariant } from "@/lib/scoring/catalog-score";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const product = await getProductBySlug((await params).slug);
  if (!product) notFound();
  const variant = product.variants[0];
  if (!variant) notFound();
  const score = scoreCatalogVariant(product, variant.id);
  // K4-C1 transition guard, not full AI fact admission. Do not consult old
  // cache/generation/fallback for a target rejected by the formal Score entry.
  const canDeliverInsight = score.status === "supported" && score.total !== null;
  const [insight, priceHistory, image] = await Promise.all([
    canDeliverInsight ? getProductInsight(product, variant) : Promise.resolve(null),
    getVariantPriceHistoryViewModel(variant.id),
    resolveCatalogImageForProduct({ productId: product.id, variantId: variant.id, legacyImage: product.image }),
  ]);

  return <><SiteHeader/><main className="mx-auto max-w-6xl px-4 py-6 sm:py-10">
    <ProductDecisionHero compareAction={<CompareToggleButton productOptions={[{ slug: product.slug, name: product.name }]} productSlug={product.slug}/>} image={image} product={product} score={score.total} variant={variant}/>
    <PlatformOffers offers={variant.offers}/>
    <PriceHistoryPanel view={priceHistory}/>
    {insight !== null ? <ProductInsightPanel insight={insight} usesDemonstrationData={hasDemonstrationCatalogOffers(variant.offers)}/> :
      <section aria-labelledby="insight-unavailable" className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-5">
        <h2 id="insight-unavailable" className="text-lg font-semibold">AI 购买建议暂不可用</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">当前评分事实不足或未通过资格检查，AI 购买建议暂不可用。请先核对商品规格与报价信息。</p>
      </section>}
    <ProductSpecifications specs={product.specs}/>
  </main><SiteFooter/></>;
}
