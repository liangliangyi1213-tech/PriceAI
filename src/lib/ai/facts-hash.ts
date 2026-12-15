import { createHash } from "node:crypto";

import type { ProductFacts } from "./types";

function stableSerialize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(",")}]`;
  }

  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableSerialize(record[key])}`)
    .join(",")}}`;
}

export function hashProductFacts(facts: ProductFacts): string {
  if (facts.admission?.version === 2) {
    // Explicit one-time v2 key transition; no legacy-key fallback or cache purge.
    return hashSemanticFacts({ ...facts, offers: [...facts.offers].sort((a,b) => {
      const l = stableSerialize(a), r = stableSerialize(b); return l < r ? -1 : l > r ? 1 : 0;
    }) });
  }
  return hashSemanticFacts(facts);
}

/** Shared deterministic serializer; existing ProductFacts input and bytes are unchanged. */
export function hashSemanticFacts(facts: unknown): string {
  return createHash("sha256").update(stableSerialize(facts)).digest("hex");
}
