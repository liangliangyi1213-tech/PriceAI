import { searchCategoryRegistry } from "@/lib/search/category-context";

export type RankingCategory = {
  id: "phones" | "computers" | "headphones" | "appliances";
  label: string;
  title: string;
  description: string;
  href: string | null;
  status: "available" | "coming_soon";
};

const rankingCategoryIds = ["phones", "computers", "headphones", "appliances"] as const;

/** Keep existing presentation/order; availability belongs to the shared registry. */
export const rankingCategories: readonly RankingCategory[] = rankingCategoryIds.map((id) => {
  const category = searchCategoryRegistry[id];
  const presentation = category.rankingPresentation!;
  return { id, label: category.label, title: presentation.title, description: presentation.description,
    href: category.capabilities.ranking ? presentation.href : null,
    status: category.capabilities.ranking ? "available" : "coming_soon" };
});