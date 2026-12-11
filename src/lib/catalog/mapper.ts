import type { Product } from "@/types/catalog";
import type { CatalogRow, OfferRow, VariantRow } from "@/lib/supabase/database.types";
import { normalizeOfferProvenanceKind } from "./provenance-contract";

export const mapCatalog = (products: CatalogRow[], variants: VariantRow[], offers: OfferRow[]): Product[] => products.map((product) => ({
  // SELECT * may include future persistence columns; keep the legacy DTO explicit.
  id: product.id,
  slug: product.slug,
  brand: product.brand,
  name: product.name,
  category: product.category,
  description: product.description,
  image: product.image,
  specs: product.specs,
  variants: variants.filter((variant) => variant.product_id === product.id).map((variant) => ({
    id: variant.id,
    productId: variant.product_id,
    storage: variant.storage,
    color: variant.color,
    region: variant.region,
    condition: variant.condition,
    performance: variant.performance,
    offers: offers.filter((offer) => offer.variant_id === variant.id).map((offer) => ({
      id: offer.id,
      variantId: offer.variant_id,
      platform: offer.platform,
      seller: offer.seller,
      title: offer.title,
      price: Number(offer.price),
      originalPrice: offer.original_price === null ? undefined : Number(offer.original_price),
      rating: offer.rating === null ? null : Number(offer.rating),
      sales: offer.sales,
      shipping: offer.shipping,
      warranty: offer.warranty,
      url: offer.url,
      updatedAt: offer.updated_at,
      matchConfidence: Number(offer.match_confidence),
      source: normalizeOfferProvenanceKind(offer.source),
    })),
  })),
}));
