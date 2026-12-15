import Link from "next/link";
import { CatalogProductImage } from "@/components/catalog/catalog-product-image";
import type { CatalogImageResolution } from "@/lib/catalog-images/types";
import type { HomeRecommendationFeed } from "@/lib/home/home-feed";
import { getHomeProductDetails } from "@/lib/home/home-feed";
import { specificationSummary } from "@/components/search/specification-summary";
import { formatPrice } from "@/lib/pricing/offers";

import { PriceAIScore } from "./priceai-score";

const noImage: CatalogImageResolution = { kind: "none", source: "none", url: null, imageId: null, platform: null };

export function FeaturedProducts({ feed, imagesByProductId }: { feed: HomeRecommendationFeed; imagesByProductId: ReadonlyMap<string, CatalogImageResolution> }) {
  return (
    <section aria-labelledby="featured-heading" className="page-shell py-12 sm:py-16">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-blue-700">{feed.eyebrow}</p>
          <h2 className="mt-2 text-2xl font-bold tracking-[-0.035em] text-slate-950 sm:text-3xl" id="featured-heading">{feed.heading}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{feed.description}</p>
        </div>
        <Link className="hidden shrink-0 text-sm font-semibold text-blue-700 hover:text-blue-800 sm:inline" href="/rankings">查看榜单 →</Link>
      </div>
      <div
        className="scrollbar-none -mx-4 mt-7 flex touch-pan-x snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto overscroll-x-contain px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4"
        data-mobile-scroll="contained"
      >
        {feed.items.map((row) => {
          const { variant, offer, score, sourceLabel, scoreDisclosure } = getHomeProductDetails(row);
          const specification = specificationSummary(row.product.category, variant);
          const availabilityLabel = row.platformCount > 1 ? "多平台可比" : "已收录报价";
          return (
            <Link
              className="surface-card group flex min-w-[calc(100%-2rem)] max-w-[20rem] snap-start flex-col overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-lg hover:shadow-blue-950/5 sm:min-w-0 sm:max-w-none"
              href={`/products/${row.product.slug}`}
              key={row.product.id}
            >
              <CatalogProductImage className="aspect-[4/3] border-b border-slate-100" productName={row.product.name} resolution={imagesByProductId.get(row.product.id) ?? noImage} />
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-600">{row.product.brand}</p>
                  <span className="rounded-lg bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700">{availabilityLabel}</span>
                </div>
                <h3 className="mt-2 text-lg font-bold tracking-[-0.025em] text-slate-950 group-hover:text-blue-700">{row.product.name}</h3>
                {specification ? <p className="mt-1 text-sm leading-5 text-slate-500">报价规格：{specification}</p> : null}
                <div className="mt-5 flex flex-wrap items-end justify-between gap-2 border-t border-slate-100 pt-4">
                  <div>
                  <p className="text-xl font-bold text-slate-950">{offer ? formatPrice(offer.price) : "暂无合格报价"}</p>
                    <p className="mt-1 text-xs text-slate-500">当前已收录报价</p>
                  </div>
                  <PriceAIScore score={score} size="compact" />
                </div>
                {sourceLabel ? <p className="mt-2 text-xs leading-5 text-slate-600">{sourceLabel}</p> : null}
                {score !== null ? <p className="mt-1 text-xs leading-5 text-slate-500">{scoreDisclosure}</p> : null}
              </div>
            </Link>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-400 sm:hidden">左右滑动查看更多商品</p>
      <Link className="mt-5 inline-flex text-sm font-semibold text-blue-700 sm:hidden" href="/rankings">查看榜单 →</Link>
    </section>
  );
}
