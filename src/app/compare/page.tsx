import Link from "next/link";

import { CompareTable } from "@/components/compare/compare-table";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { getProducts } from "@/lib/catalog/repository";
import { buildCompareProducts } from "@/lib/compare/compare-products";
import { appendCompareVariants, parseCompareQuery } from "@/lib/compare/query";

type CompareSearchParams = {
  products?: string | string[];
  [key: string]: string | string[] | undefined;
};

export const dynamic = "force-dynamic";

export default async function ComparePage({ searchParams }: { searchParams: Promise<CompareSearchParams> }) {
  const params = await searchParams;
  const requestedSlugs = parseCompareQuery(params.products);
  const selection = Object.fromEntries(requestedSlugs.filter((slug) => Object.hasOwn(params, `variant.${slug}`))
    .map((slug) => [slug, typeof params[`variant.${slug}`] === "string" ? params[`variant.${slug}`] as string : ""]));
  const catalog = await getProducts();
  const comparedProducts = buildCompareProducts(catalog, requestedSlugs, selection);
  const addParams = new URLSearchParams();
  comparedProducts.forEach((row) => addParams.append("compare", row.slug));
  appendCompareVariants(addParams, comparedProducts.map((row) => row.slug), selection);
  const addHref = `/search?${addParams}`;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto min-h-screen max-w-6xl px-4 py-8 sm:py-12">
        <p className="text-sm font-semibold text-blue-700">PriceAI</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">商品对比</h1>
        <p className="mt-2 text-slate-600">把价格、商品信息和评分放在一起看。仅展示已收录数据，购买前请核对商品规格。</p>
        <p className="mt-2 text-sm text-slate-500">默认选择按规格标识排序的首个规格，不按低价切换。修改规格后点击更新；使用下方入口继续添加商品，将保留已有商品与规格选择。</p>
        <div className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2">
          {comparedProducts.map((row) => {
            const product = catalog.find((p) => p.slug === row.slug)!;
            const remaining = comparedProducts.filter((p) => p.slug !== row.slug);
            const remove = new URLSearchParams({ products: remaining.map((p) => p.slug).join(",") });
            for (const other of remaining) if (Object.hasOwn(selection, other.slug)) remove.set(`variant.${other.slug}`, selection[other.slug]);
            return <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4" key={row.slug}>
              <h2 className="font-semibold [overflow-wrap:anywhere]">{row.name}</h2>
              <p className="my-2 text-sm text-slate-600">{row.selectionSource === "explicit" ? "用户已选择规格" : row.selectionSource === "invalid" ? "所选规格已失效或不属于此商品，请重新选择" : "自动选择：目录首个规格"}</p>
              {/* Restore the URL-selected specification, not a cached unsubmitted form value, on history navigation. */}
              <form action="/compare" method="get" autoComplete="off" className="grid min-w-0 gap-2">
                <input type="hidden" name="products" value={comparedProducts.map((p) => p.slug).join(",")} />
                {comparedProducts.filter((p) => p.slug !== row.slug && Object.hasOwn(selection, p.slug)).map((p) => <input key={p.slug} type="hidden" name={`variant.${p.slug}`} value={selection[p.slug]} />)}
                <label className="text-sm" htmlFor={`variant-${row.slug}`}>比较规格</label>
                <select className="min-h-11 w-full min-w-0 max-w-full rounded-lg border border-slate-300 p-2 text-sm" id={`variant-${row.slug}`} name={`variant.${row.slug}`} defaultValue={row.selectedVariantId ?? ""}>
                  <option value="" disabled>请选择有效规格</option>
                  {product.variants.filter((v) => v.productId === product.id).map((v) => <option key={v.id} value={v.id}>{[v.storage, v.color, v.region, v.condition].join(" · ")}</option>)}
                </select>
                <button className="min-h-11 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white" type="submit">更新比较规格</button>
              </form>
              {row.lowestPrice === null ? <p className="mt-2 text-sm text-slate-600">当前规格暂无合格 已收录报价，不借用其他规格价格。</p> : null}
              <Link className="mt-2 inline-flex min-h-11 items-center px-2 text-sm text-slate-600" href={`/compare?${remove}`}>移除此商品</Link>
            </section>;
          })}
        </div>
        <Link className="mt-3 inline-flex min-h-11 items-center text-sm text-blue-700" href={addHref}>返回搜索添加商品（最多4款）</Link>

        {comparedProducts.length >= 2 ? (
          <section aria-label="商品对比表格" className="mt-8">
            <CompareTable products={comparedProducts} />
          </section>
        ) : (
          <section className="mt-8 rounded-2xl border border-dashed border-slate-300 p-8 text-center">
            <h2 className="text-lg font-semibold text-slate-950">请选择至少 2 款有效商品进行对比</h2>
            <p className="mt-2 text-sm text-slate-600">可在搜索结果中加入 2 至 4 款商品，再开始对比。</p>
            <Link className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700" href={addHref}>返回搜索商品</Link>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
