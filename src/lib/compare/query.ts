export const compareProductLimit = 4;

/** Preserve viewing context while updating only Compare selection. */
export function updateCompareContext(current: URLSearchParams, selected: string[], added?: { slug: string; id: string }) {
  const next = new URLSearchParams(current);
  next.delete("compare");
  for (const key of [...next.keys()]) if (key.startsWith("variant.") && !selected.includes(key.slice(8))) next.delete(key);
  if (selected.length) next.set("compare", selected.join(","));
  if (added && selected.includes(added.slug)) next.set(`variant.${added.slug}`, added.id);
  return next;
}

/** Transport only: invalid/duplicate selections stay explicitly invalid until Catalog validation. */
export function compareVariantContext(slugs: string[], params: Record<string, string | string[] | undefined>): Record<string, string> {
  return Object.fromEntries(slugs.filter((slug) => Object.hasOwn(params, `variant.${slug}`))
    .map((slug) => { const value = params[`variant.${slug}`]; return [slug, typeof value === "string" ? value : ""]; }));
}

export function appendCompareVariants(params: URLSearchParams, slugs: string[], variants: Readonly<Record<string, string>> = {}) {
  for (const slug of slugs) if (Object.hasOwn(variants, slug)) params.set(`variant.${slug}`, variants[slug]);
}

type CompareParam = string | string[] | undefined;

/** Parses a shareable comparison URL without validating catalog existence. */
export function parseCompareQuery(value: CompareParam): string[] {
  const rawValues = Array.isArray(value) ? value : [value];
  const slugs = rawValues
    .flatMap((item) => item?.split(",") ?? [])
    .map((slug) => slug.trim())
    .filter(Boolean);

  return slugs.filter((slug, index) => slugs.indexOf(slug) === index).slice(0, compareProductLimit);
}
