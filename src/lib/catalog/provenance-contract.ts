export const OFFER_PROVENANCE_KINDS = [
  "mock",
  "seed",
  "catalog",
  "platform_sync",
  "verified_platform",
  "live_platform",
  "unknown",
] as const;

export type OfferProvenanceKind = typeof OFFER_PROVENANCE_KINDS[number];

const knownOfferProvenanceKinds = new Set<string>(OFFER_PROVENANCE_KINDS);

/** Converts persisted or adapter-provided input to a fail-closed canonical source. */
export function normalizeOfferProvenanceKind(value: unknown): OfferProvenanceKind {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  return knownOfferProvenanceKinds.has(normalized)
    ? normalized as OfferProvenanceKind
    : "unknown";
}
