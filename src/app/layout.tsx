import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { isOfflinePreview } from "@/lib/testing/offline-preview";
export const metadata: Metadata={title:"PriceAI｜智能购物决策助手",description:"比较平台报价、查看历史价格，结合评分与购买建议，找到更适合你的商品。"};
export default function RootLayout({children}:{children:ReactNode}){return <html lang="zh-CN"><body className="min-h-screen bg-white font-sans text-slate-950 antialiased">{isOfflinePreview() ? <p className="bg-amber-100 p-3 text-center text-sm font-semibold">离线测试数据，非真实平台报价；网络与生产依赖已隔离。</p> : null}{children}</body></html>}
