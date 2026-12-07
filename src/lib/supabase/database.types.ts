export type CatalogRow = {
  id: string; slug: string; brand: string; name: string; category: "phone";
  description: string; image: string; specs: Record<string, string>;
};

export type VariantRow = {
  id: string; product_id: string; storage: string; color: string; region: string;
  condition: "全新" | "二手" | "官翻"; performance: number;
};

export type OfferRow = {
  id: string; variant_id: string; platform: string; seller: string; title: string;
  price: number; original_price: number | null; rating: number | null; sales: number | null;
  shipping: string | null; warranty: string | null; url: string; updated_at: string;
  match_confidence: number; offer_identity?: string; external_product_id?: string | null;
  external_variant_id?: string | null; last_seen_at?: string | null; source?: string | null;
};

export type ProductInsightRow = {
  id: string; product_id: string; variant_id: string; facts_hash: string;
  insight: unknown; model: string; created_at: string; updated_at: string;
};

export type PriceHistoryRow = {
  id: string; product_id: string; variant_id: string; platform: string;
  external_offer_id: string | null; price: number | string;
  original_price: number | string | null; currency: string; recorded_at: string; source: string | null;
  created_at: string;
};

export type CatalogSyncRunRow = {
  id: string; platform: string; query: string;
  status: "running" | "success" | "partial_failure" | "failed"; dry_run: boolean;
  fetched_count: number; matched_count: number; unmatched_count: number;
  ambiguous_count: number; rejected_count: number; offer_upsert_count: number;
  price_snapshot_count: number; write_failure_count: number; started_at: string;
  finished_at: string | null; duration_ms: number | null; error_code: string | null;
  error_summary: string | null; created_at: string;
};

export type ProductImageRow = {
  id: string; product_id: string; variant_id: string | null;
  target_type: "product" | "variant"; role: "primary" | "gallery";
  status: "candidate" | "approved" | "rejected" | "unavailable";
  is_primary: boolean; platform: string; external_product_id: string;
  external_variant_id: string | null; source_kind: string; source_url: string;
  source_host: string; source_url_hash: string; match_confidence: number | null;
  match_evidence: unknown; verification_method: string | null; verified_at: string | null;
  verified_by: string | null; rejection_reason: string | null;
  unavailable_reason: string | null; content_hash: string | null;
  storage_bucket: string | null; storage_object_path: string | null;
  content_type: string | null;
  width: number | null; height: number | null; mirrored_at: string | null;
  last_checked_at: string | null;
  first_seen_at: string; last_seen_at: string; status_changed_at: string;
  created_at: string; updated_at: string;
};

export type ProductImagePrimaryEventRow = {
  id: string; product_id: string; variant_id: string | null;
  target_type: "product" | "variant"; previous_image_id: string | null;
  new_image_id: string | null; action: "initial" | "replace" | "rollback" | "clear";
  reason: string; changed_by: string; created_at: string;
};

export type ProductImagePromotionRow = {
  promoted_image_id: string;
  replaced_image_id: string | null;
  promotion_action: "initial" | "replace" | "rollback";
  primary_event_id: string;
};

export type ProductImageMirrorJobRow = {
  id: string;
  image_id: string;
  primary_event_id: string;
  status: "pending" | "processing" | "succeeded" | "retry_wait" | "permanently_failed" | "cancelled";
  attempt_count: number;
  next_attempt_at: string | null;
  last_error_code: string | null;
  policy_version: number;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  updated_at: string;
};
