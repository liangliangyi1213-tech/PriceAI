import type { Product } from "@/types/catalog";

export const searchCategoryIds = ["all", "phones", "clothing", "computers", "headphones", "appliances", "beauty", "household", "food"] as const;

export type SearchCategoryId = (typeof searchCategoryIds)[number];
export type SearchMatcherId = "phone" | null;
export type SearchContextSource = "explicit" | "catalog" | "keyword" | "fallback";

export type SearchFacetCapabilities = {
  brands: boolean;
  price: boolean;
  score: boolean;
  rating: boolean;
  sales: boolean;
};

export type SearchCategoryConfig = {
  id: SearchCategoryId;
  label: string;
  catalogCategories: readonly string[];
  keywords: readonly string[];
  matcher: SearchMatcherId;
  taobaoCategoryId?: string;
  facets: SearchFacetCapabilities;
  status: "supported" | "planned" | "aggregate";
  /** Implementation availability only: never grants platform rights or fact readiness. */
  capabilities: Readonly<{
    variantEvidence: "phone" | null;
    scorePolicy: "phone_v1" | null;
    aiFactsPolicy: "catalog_facts" | null;
    catalogSyncPolicy: "phone_trust_gate" | null;
    liveReferenceSearch: boolean;
    ranking: boolean;
  }>;
  rankingPresentation?: Readonly<{ title: string; description: string; href: string | null }>;
};

export type SearchContext = SearchCategoryConfig & { source: SearchContextSource };

const NO_FACETS: SearchFacetCapabilities = {
  brands: false,
  price: false,
  score: false,
  rating: false,
  sales: false,
};

const PHONE_FACETS: SearchFacetCapabilities = {
  brands: true,
  price: true,
  score: true,
  rating: true,
  sales: true,
};

const NO_CAPABILITIES = Object.freeze({ variantEvidence: null, scorePolicy: null, aiFactsPolicy: null, catalogSyncPolicy: null, liveReferenceSearch: false, ranking: false });
const planned = { status: "planned" as const, capabilities: NO_CAPABILITIES };
const comingSoonDescription = "将在建立完整商品目录和评分模型后开放。";

export const searchCategoryRegistry: Readonly<Record<SearchCategoryId, SearchCategoryConfig>> = {
  all: {
    status: "aggregate", capabilities: NO_CAPABILITIES,
    id: "all",
    label: "全部商品",
    catalogCategories: [],
    keywords: [],
    matcher: null,
    facets: NO_FACETS,
  },
  phones: {
    status: "supported",
    capabilities: { variantEvidence: "phone", scorePolicy: "phone_v1", aiFactsPolicy: "catalog_facts", catalogSyncPolicy: "phone_trust_gate", liveReferenceSearch: true, ranking: true },
    rankingPresentation: { title: "手机性价比榜", description: "综合当前收录报价、配置、口碑与保障，找到更值得关注的手机。", href: "/rankings/phones" },
    id: "phones",
    label: "手机",
    catalogCategories: ["phone"],
    keywords: ["手机", "智能手机", "iphone", "smartphone"],
    matcher: "phone",
    taobaoCategoryId: "1512",
    facets: PHONE_FACETS,
  },
  clothing: {
    ...planned,
    id: "clothing",
    label: "服饰",
    catalogCategories: ["clothing", "shoes"],
    keywords: ["衣服", "服饰", "服装", "外套", "衬衫", "裤子", "裙子", "鞋子", "鞋"],
    matcher: null,
    facets: NO_FACETS,
  },
  computers: {
    ...planned,
    rankingPresentation: { title: "电脑榜单", description: comingSoonDescription, href: null },
    id: "computers",
    label: "电脑",
    catalogCategories: ["computer", "laptop"],
    keywords: ["电脑", "笔记本", "台式机", "laptop", "macbook"],
    matcher: null,
    facets: NO_FACETS,
  },
  headphones: {
    ...planned,
    rankingPresentation: { title: "耳机榜单", description: comingSoonDescription, href: null },
    id: "headphones",
    label: "耳机",
    catalogCategories: ["headphones"],
    keywords: ["耳机", "耳麦", "headphone", "earbuds", "airpods"],
    matcher: null,
    facets: NO_FACETS,
  },
  appliances: {
    ...planned,
    rankingPresentation: { title: "家电榜单", description: comingSoonDescription, href: null },
    id: "appliances",
    label: "家电",
    catalogCategories: ["appliance"],
    keywords: ["家电", "冰箱", "洗衣机", "空调", "电视", "微波炉"],
    matcher: null,
    facets: NO_FACETS,
  },
  beauty: { ...planned, id: "beauty", label: "美妆个护", catalogCategories: ["beauty", "personal_care"], keywords: ["美妆", "个护", "口红", "护肤"], matcher: null, facets: NO_FACETS },
  household: { ...planned, id: "household", label: "日用品", catalogCategories: ["household"], keywords: ["日用品"], matcher: null, facets: NO_FACETS },
  food: { ...planned, id: "food", label: "食品", catalogCategories: ["food"], keywords: ["食品", "零食"], matcher: null, facets: NO_FACETS },
};

/** Explicit capability lookup; unknown is not a phone or an enabled category. */
export function resolveCategoryCapability(value: unknown): { status: "supported" | "planned" | "aggregate"; config: SearchCategoryConfig } | { status: "unsupported"; config: null } {
  if (typeof value !== "string") return { status: "unsupported", config: null };
  const id = value.trim().toLowerCase();
  if (!searchCategoryIds.includes(id as SearchCategoryId)) return { status: "unsupported", config: null };
  const config = searchCategoryRegistry[id as SearchCategoryId];
  return { status: config.status, config };
}

export function getSearchCategory(value: unknown): SearchCategoryConfig {
  // Legacy navigation compatibility: unknown remains an unprivileged all view.
  return resolveCategoryCapability(value).config ?? searchCategoryRegistry.all;
}

function context(config: SearchCategoryConfig, source: SearchContextSource): SearchContext {
  return { ...config, facets: { ...config.facets }, source };
}

function categoryFromCatalog(products: readonly Product[]): SearchCategoryConfig | undefined {
  const matches = searchCategoryIds
    .filter((id) => id !== "all")
    .map((id) => searchCategoryRegistry[id])
    .filter((config) => products.some((product) => config.catalogCategories.includes(product.category)));
  return matches.length === 1 ? matches[0] : undefined;
}

function categoryFromKeyword(query: string | undefined): SearchCategoryConfig | undefined {
  const normalized = query?.normalize("NFKC").trim().toLowerCase();
  if (!normalized) return undefined;
  return searchCategoryIds
    .filter((id) => id !== "all")
    .map((id) => searchCategoryRegistry[id])
    .find((config) => config.keywords.some((keyword) => normalized.includes(keyword)));
}

export function resolveSearchContext({
  requestedCategory,
  query,
  catalogMatches,
}: {
  requestedCategory?: SearchCategoryId;
  query?: string;
  catalogMatches: readonly Product[];
}): SearchContext {
  if (requestedCategory !== undefined) return context(getSearchCategory(requestedCategory), "explicit");
  const catalogCategory = categoryFromCatalog(catalogMatches);
  if (catalogCategory) return context(catalogCategory, "catalog");
  const keywordCategory = categoryFromKeyword(query);
  if (keywordCategory) return context(keywordCategory, "keyword");
  return context(searchCategoryRegistry.all, "fallback");
}

export function filterCatalogProductsForContext(products: readonly Product[], searchContext: SearchContext): Product[] {
  if (searchContext.id === "all") return [...products];
  return products.filter((product) => searchContext.catalogCategories.includes(product.category));
}

export function availableCatalogCategories(products: readonly Product[]): SearchCategoryConfig[] {
  return searchCategoryIds
    .filter((id) => id !== "all")
    .map((id) => searchCategoryRegistry[id])
    .filter((config) => products.some((product) => config.catalogCategories.includes(product.category)));
}
