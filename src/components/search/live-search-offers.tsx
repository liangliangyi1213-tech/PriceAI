import type { LivePinduoduoOffer } from "@/lib/search/pinduoduo-live-offer";
import type { LiveTaobaoProductOffer } from "@/lib/search/taobao-live-offer";
import type { Product } from "@/types/catalog";
import { liveSourceStatusText, type LiveSourceStatus } from "@/lib/search/live-source-state";

import { LivePinduoduoOffers } from "./live-pinduoduo-offers";
import { LiveTaobaoOffers } from "./live-taobao-offers";

export function LiveSearchOffers({
  pinduoduoOffers,
  taobaoOffers,
  product,
  attempted = false,
  pinduoduoStatus,
  taobaoStatus,
}: {
  pinduoduoOffers: readonly LivePinduoduoOffer[];
  taobaoOffers: readonly LiveTaobaoProductOffer[];
  product: Product;
  attempted?: boolean;
  pinduoduoStatus?: LiveSourceStatus;
  taobaoStatus?: LiveSourceStatus;
}) {
  const messages = [liveSourceStatusText("拼多多", pinduoduoStatus), liveSourceStatusText("淘宝", taobaoStatus)].filter(Boolean);
  if (!pinduoduoOffers.length && !taobaoOffers.length && !messages.length) return attempted
    ? <p className="min-w-0 rounded-xl bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-500">暂未获取到匹配的平台参考报价，可能暂无匹配或平台暂不可用；不影响上方 Catalog 已收录报价。</p>
    : null;

  return (
    <section aria-label="实时平台报价" className="min-w-0 rounded-2xl border border-blue-100 bg-blue-50/35 p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-bold text-slate-950">实时平台报价</h3>
        <p className="text-xs text-slate-500">平台实时数据；是否可比取决于规格证据</p>
      </div>
      <div className="grid min-w-0 gap-5">
        {messages.map((message) => <p className="text-xs leading-5 text-slate-500" key={message}>{message}；不影响 Catalog 已收录报价。</p>)}
        <LivePinduoduoOffers offers={pinduoduoOffers} product={product} />
        <LiveTaobaoOffers offers={taobaoOffers} productName={product.name} />
      </div>
    </section>
  );
}
