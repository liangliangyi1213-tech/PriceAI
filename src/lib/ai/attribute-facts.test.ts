import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { phones } from "@/data/phones";
import { projectLegacyPhoneProduct } from "@/lib/catalog/phone-attributes";
import { observeCatalogOffer } from "@/lib/pricing/observation";
import { buildProductFacts } from "./product-insight";
import { hashProductFacts, hashSemanticFacts } from "./facts-hash";
import { buildCategoryAttributeFacts, observeCatalogAttributes } from "./attribute-facts";

function input() {
  const product = structuredClone(phones[0]), variant = product.variants[0], offer = variant.offers[0];
  return { categoryId: "phones", product, variantId: variant.id, offerId: offer.id, now: "2026-12-12T10:00:00Z",
    evidence: observeCatalogAttributes(product, variant.id)! , price: observeCatalogOffer(product, offer) };
}
describe("AI category attribute facts, not production AI wiring", () => {
  it("admits explicit demo facts and labels algorithm inputs separately", () => {
    const r = buildCategoryAttributeFacts(input());
    expect(r).toMatchObject({ status: "supported", attributeAdmission: { allowed: true } });
    expect(r.facts?.provenance.demonstration).toBe(true);
    expect(r.facts?.attributes).toHaveLength(5);
    expect(r.facts?.algorithmInputs.afterSales).toMatchObject({ value: 90, isPlatformFact: false });
    expect(r.facts?.offerFacts.warranty).not.toBe(90);
    expect(JSON.stringify(r.facts)).not.toContain("label");
  });
  it.each(["clothing", "food", "beauty", "unknown", "all"])("does not authorize recommendations or health/fit claims for %s", (categoryId) => {
    expect(buildCategoryAttributeFacts({ ...input(), categoryId }).facts).toBeNull();
  });
  it.each(["catalog", "platform_sync", "unknown", "live_platform"])("does not admit numeric %s facts", (source) => {
    const i = input(); i.product.variants[0].offers.forEach((o) => { o.source = source; o.url = ""; });
    expect(buildCategoryAttributeFacts(i).facts).toBeNull();
  });
  it("admits verified fields individually, without filling missing service/rating/sales facts", () => {
    const i = input(); Object.assign(i.product.variants[0].offers[0], { source: "verified_platform", rating: null, sales: null, warranty: null, shipping: null });
    expect(buildCategoryAttributeFacts(i).facts?.offerFacts).toMatchObject({ rating: null, sales: null, shipping: null, warranty: null });
    expect(buildCategoryAttributeFacts(i).facts?.offerFacts.price).not.toBeNull();
  });
  it.each(["conditional", "product_reference"] as const)("does not promote %s to a confirmed AI price", (kind) => {
    const i = input(); i.price = { ...i.price, kind };
    expect(buildCategoryAttributeFacts(i).facts?.offerFacts.price).toBeNull();
    expect(buildCategoryAttributeFacts(i).priceAdmission.allowed).toBe(false);
  });
  it("does not trust caller-supplied provenance over the actual Catalog Offer", () => {
    const i = input(); i.product.variants[0].offers[0].source = "unknown";
    expect(buildCategoryAttributeFacts(i).facts).toBeNull();
  });
  it.each(["synthetic_fixture", "untrusted"] as const)("does not authorize %s attribute evidence", (origin) => {
    const i = input(); i.evidence.origin = origin;
    const r = buildCategoryAttributeFacts(i);
    expect(r.attributeAdmission).toMatchObject({ allowed: false, reason: "source_not_admitted" });
    expect(r.facts?.attributes).toEqual([]);
  });
  it.each(["title_only", "none"] as const)("does not use %s as structured attributes", (source) => {
    const i = input(); i.evidence.source = source;
    expect(buildCategoryAttributeFacts(i).attributeAdmission.allowed).toBe(false);
  });
  it.each(["unknown", "not_applicable", "conflict"] as const)("does not fill required %s specs", (state) => {
    const i = input(); i.evidence.variantAttributes = { ...i.evidence.variantAttributes, "phone.color": { state } };
    expect(buildCategoryAttributeFacts(i).attributeAdmission.allowed).toBe(false);
  });
  it("rejects unknown versions, wrong scope, conflicting values and cross-Product evidence", () => {
    const a = input(); a.evidence.schemaVersion = 99;
    expect(buildCategoryAttributeFacts(a).attributeAdmission.reason).toBe("unsupported_version");
    const b = input(); b.evidence.productId = "foreign";
    expect(buildCategoryAttributeFacts(b).attributeAdmission.reason).toBe("identity_conflict");
    const c = input(); c.evidence.variantAttributes = { ...c.evidence.variantAttributes, "phone.model": c.evidence.productAttributes["phone.model"] };
    expect(buildCategoryAttributeFacts(c).attributeAdmission.allowed).toBe(false);
    const d = input(); d.evidence.variantAttributes = { ...d.evidence.variantAttributes, "phone.color": { state: "known", kind: "string", value: "other" } };
    expect(buildCategoryAttributeFacts(d).attributeAdmission.reason).toBe("attribute_conflict");
  });
  it("uses canonical schema only and does not leak arbitrary provider indicators/spec text", () => {
    const i = input(); i.evidence.variantAttributes = { ...i.evidence.variantAttributes, sales_tip: { state: "known", kind: "string", value: "provider-only" } };
    i.product.specs["功效"] = "unverified-claim";
    const r = buildCategoryAttributeFacts(i);
    expect(r.attributeAdmission.allowed).toBe(false);
    expect(JSON.stringify(r.facts)).not.toContain("provider-only");
    expect(JSON.stringify(r.facts)).not.toContain("unverified-claim");
  });
  it("changes semantic hashes with provenance, readiness, version and admitted specs but not display labels", () => {
    const i = input(); const facts = buildCategoryAttributeFacts(i).facts!;
    const j = input(); j.product.variants[0].offers[0].source = "verified_platform";
    expect(hashSemanticFacts(buildCategoryAttributeFacts(j).facts)).not.toBe(hashSemanticFacts(facts));
    const k = input(); k.evidence.schemaVersion = 2;
    expect(hashSemanticFacts(buildCategoryAttributeFacts(k).facts)).not.toBe(hashSemanticFacts(facts));
    // Product.name is the legacy phone MODEL identity, not merely a UI label.
    const l = input(); l.product.description = "只改展示说明"; l.product.specs = { display: "新标签" };
    expect(hashSemanticFacts(buildCategoryAttributeFacts(l).facts)).toBe(hashSemanticFacts(facts));
    const m = input(); m.product.variants[0].color = "different"; m.evidence = observeCatalogAttributes(m.product, m.variantId)!;
    expect(hashSemanticFacts(buildCategoryAttributeFacts(m).facts)).not.toBe(hashSemanticFacts(facts));
    expect(hashSemanticFacts({ ...facts, categoryId: "other" })).not.toBe(hashSemanticFacts(facts));
  });
  it("keeps legacy AI facts and cache hashing byte-compatible after offline evaluation", () => {
    const i = input(); const facts = buildProductFacts(i.product, i.product.variants[0]);
    const before = hashProductFacts(facts); const serialize = (value: unknown): string => value === null || typeof value !== "object"
      ? JSON.stringify(value) : Array.isArray(value) ? `[${value.map(serialize).join(",")}]`
        : `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${serialize((value as Record<string, unknown>)[key])}`).join(",")}}`;
    // The legacy serializer stays compatible, while formal v2 facts deliberately
    // use new admission metadata and order normalization instead of old keys.
    const legacyShape = { ...facts }; delete legacyShape.admission;
    expect(hashProductFacts(legacyShape)).toBe(createHash("sha256").update(serialize(legacyShape)).digest("hex"));
    buildCategoryAttributeFacts(i);
    expect(buildProductFacts(i.product, i.product.variants[0])).toEqual(facts);
    expect(hashProductFacts(facts)).toBe(before);
    expect(projectLegacyPhoneProduct(i.product).ok).toBe(true);
  });
  it("does not change the semantic hash for equivalent decimal formatting or input key order", () => {
    const a = input(), b = input();
    a.price = { ...a.price, amount: String(Number(a.price.amount)) };
    b.price = { ...b.price, amount: Number(b.price.amount).toFixed(2) };
    b.product.variants[0].storage = b.product.variants[0].storage.replace("GB", ".0GB");
    b.evidence = observeCatalogAttributes(b.product, b.variantId)!;
    b.evidence.variantAttributes = Object.fromEntries(Object.entries(b.evidence.variantAttributes).reverse());
    expect(hashSemanticFacts(buildCategoryAttributeFacts(a).facts)).toBe(hashSemanticFacts(buildCategoryAttributeFacts(b).facts));
  });
  it("returns insufficient data when only algorithm metadata remains", () => {
    const i = input(); Object.assign(i.product.variants[0].offers[0], { rating: null, sales: null, shipping: null, warranty: null });
    i.price = { ...i.price, kind: "conditional" }; i.evidence.origin = "untrusted";
    expect(buildCategoryAttributeFacts(i)).toMatchObject({ status: "insufficient_data", reason: "facts_insufficient", facts: null });
  });
  it("rechecks missing AI strategy and actual price identity/expiry", async () => {
    const { searchCategoryRegistry } = await import("@/lib/search/category-context");
    const old = searchCategoryRegistry.phones.capabilities;
    try {
      searchCategoryRegistry.phones.capabilities = { ...old, aiFactsPolicy: null };
      expect(buildCategoryAttributeFacts(input()).reason).toBe("strategy_unavailable");
    } finally { searchCategoryRegistry.phones.capabilities = old; }
    const a = input(); a.price = { ...a.price, validUntil: a.now, observedAt: "2026-12-12T09:00:00Z" };
    expect(buildCategoryAttributeFacts(a).priceAdmission.reason).toBe("expired");
    const b = input(); b.price = { ...b.price, variantId: "foreign" };
    expect(buildCategoryAttributeFacts(b).priceAdmission.allowed).toBe(false);
  });
});
