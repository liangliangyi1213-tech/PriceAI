import { notFound } from "next/navigation";
import Link from "next/link";
import { CompareBar, CompareToggleButton } from "@/components/compare/compare-selection";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { PriceHistoryPanel } from "@/components/price-history/price-history-panel";
import { PlatformOffers } from "@/components/product/platform-offers";
import { ProductDecisionHero } from "@/components/product/product-decision-hero";
import { ProductInsightPanel } from "@/components/product/product-insight-panel";
import { ProductSpecifications } from "@/components/product/product-specifications";
import { getProductInsight } from "@/lib/ai/product-insight";
import { getProducts } from "@/lib/catalog/repository";
import { resolveCatalogVariant } from "@/lib/compare/variant-context";
import { appendCompareVariants, compareVariantContext, parseCompareQuery } from "@/lib/compare/query";
import { evaluatePriceObservation, observeCatalogOffer } from "@/lib/pricing/observation";
import { resolveCatalogImageForProduct } from "@/lib/catalog-images/service";
import { getVariantPriceHistoryViewModel } from "@/lib/price-history/service";
import { hasDemonstrationCatalogOffers } from "@/lib/pricing/offer-provenance";
import { scoreCatalogVariant } from "@/lib/scoring/catalog-score";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const catalog = await getProducts();
  const slug = (await params).slug;
  const product = catalog.find((item) => item.slug === slug);
  if (!product) notFound();
  const query = await searchParams ?? {};
  const explicit = Object.hasOwn(query, "viewVariant");
  const variant = resolveCatalogVariant(product, explicit ? typeof query.viewVariant === "string" ? query.viewVariant : "" : product.variants[0]?.id);
  const compareSlugs = parseCompareQuery(query.compare).filter((id) => catalog.some((item) => item.slug === id));
  const compareVariants = compareVariantContext(compareSlugs, query);
  const productOptions = catalog.map((item) => ({ slug: item.slug, name: item.name }));
  const continuation = new URLSearchParams();
  compareSlugs.forEach((id) => continuation.append("compare", id));
  appendCompareVariants(continuation, compareSlugs, compareVariants);
  const selector = <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4">
    <form method="get" className="flex flex-wrap items-end gap-3">
      {Array.from(continuation).map(([name, value]) => <input key={`${name}:${value}`} name={name} value={value} type="hidden" />)}
      <label className="min-w-0 flex-1 text-sm">当前查看规格<select key={variant?.id ?? "invalid"} name="viewVariant" className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 p-2" defaultValue={variant?.id ?? ""}>
        <option disabled value="">请选择有效规格</option>
        {product.variants.filter((item) => resolveCatalogVariant(product, item.id)).map((item) => <option key={item.id} value={item.id}>{[item.storage, item.color, item.region, item.condition].join(" · ")}</option>)}
      </select></label>
      <button className="min-h-11 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white">查看此规格</button>
    </form><p className="mt-2 text-xs leading-5 text-slate-500">切换查看规格不会覆盖已加入对比的规格选择。</p>
  </section>;
  if (!variant) return <><SiteHeader/><main className="mx-auto max-w-6xl px-4 py-6"><h1 className="mb-4 text-2xl font-bold">{product.name}</h1>{selector}<p>所选规格无效或不属于此商品，请重新选择。当前无有效规格报价，暂不评分，AI 购买建议暂不可用。</p><CompareBar productOptions={productOptions}/></main><SiteFooter/></>;
  const now = new Date().toISOString();
  const displayVariant = { ...variant, offers: variant.offers.filter((offer) => evaluatePriceObservation(observeCatalogOffer(product, offer), {
    product, selectedVariantId: variant.id, objectKey: "retail_item", now,
  }).uses.compare.allowed) };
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
    {selector}
    <ProductDecisionHero compareAction={<CompareToggleButton productOptions={productOptions} productSlug={product.slug} currentVariantId={variant.id}/>} image={image} product={product} score={score.total} variant={displayVariant}/>
    <CompareBar productOptions={productOptions}/>
    <Link className="my-3 inline-flex min-h-11 items-center text-sm text-blue-700" href={`/search?${continuation}`}>返回搜索继续添加对比商品</Link>
    <PlatformOffers offers={displayVariant.offers}/>
    <PriceHistoryPanel view={priceHistory}/>
    {insight !== null ? <ProductInsightPanel insight={insight} usesDemonstrationData={hasDemonstrationCatalogOffers(variant.offers)}/> :
      <section aria-labelledby="insight-unavailable" className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-5">
        <h2 id="insight-unavailable" className="text-lg font-semibold">AI 购买建议暂不可用</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">当前评分事实不足或未通过资格检查，AI 购买建议暂不可用。请先核对商品规格与报价信息。</p>
      </section>}
    <ProductSpecifications specs={product.specs}/>
  </main><SiteFooter/></>;
}
