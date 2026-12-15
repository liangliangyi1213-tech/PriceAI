import { afterEach, describe, expect, it, vi } from "vitest";
import { phones } from "@/data/phones";
import { buildProductFacts, getProductInsight, fallbackInsight } from "./product-insight";
import { hashProductFacts } from "./facts-hash";
import * as observations from "@/lib/pricing/observation";
import * as attributes from "./attribute-facts";
afterEach(() => vi.restoreAllMocks());
function fixture() { return structuredClone(phones[0]); }
describe("formal AI admission and cache boundary", () => {
  it("binds identity/version/readiness into a versioned hash without using free-form specs", () => {
    const p = fixture(); p.specs["功效"] = "unsupported-claim";
    const f = buildProductFacts(p, p.variants[0]);
    expect(f.admission).toMatchObject({ version: 2, productId: p.id, variantId: p.variants[0].id, eligible: true });
    expect(JSON.stringify(f)).not.toContain("unsupported-claim");
    const q = fixture(); q.specs = { label: "changed-display" };
    expect(hashProductFacts(buildProductFacts(q, q.variants[0]))).toBe(hashProductFacts(f));
  });
  it.each(["conditional", "product_reference"] as const)("does not promote %s to AI price", (kind) => {
    const original = observations.observeCatalogOffer;
    vi.spyOn(observations, "observeCatalogOffer").mockImplementation((p,o) => ({ ...original(p,o), kind }));
    const p = fixture(), f = buildProductFacts(p,p.variants[0]);
    expect(f.lowestPrice).toBeNull(); expect(f.offers.every((o) => o.price === null)).toBe(true);
  });
  it("checks AI price usage separately from Score", () => {
    const original = observations.evaluatePriceObservation;
    vi.spyOn(observations,"evaluatePriceObservation").mockImplementation((p,c) => { const r = original(p,c); return { ...r, uses: { ...r.uses, aiPriceFact: { allowed:false, reason:"fact_not_ready" } } }; });
    const p = fixture(), f=buildProductFacts(p,p.variants[0]);
    expect(f.valueScore).not.toBeNull(); expect(f.lowestPrice).toBeNull();
  });
  it.each(["foreign", "clothing", "missing_attributes"])("refuses %s before consulting cache or generating", async (scenario) => {
    const p=fixture(), v=p.variants[0];
    if(scenario==="foreign") v.productId="other";
    if(scenario==="clothing") (p as {category:string}).category="clothing";
    if(scenario==="missing_attributes") v.color="";
    const cache={get:vi.fn().mockResolvedValue(fallbackInsight(buildProductFacts(phones[0],phones[0].variants[0]))),upsert:vi.fn()};
    const generate=vi.fn(); const r=await getProductInsight(p,v,{cache,generate});
    expect(cache.get).not.toHaveBeenCalled(); expect(generate).not.toHaveBeenCalled(); expect(cache.upsert).not.toHaveBeenCalled();
    expect(r.verdict).toContain("暂不可用");
  });
  it("uses the formal score and excludes malformed prices even when another offer is healthy", () => {
    const p=fixture(), v=p.variants[0]; v.offers[0].price=1.001;
    const f=buildProductFacts(p,v); expect(f.lowestPrice).toBe(7599); expect(f.valueScore).not.toBe(95);
  });
  it("invalidates cache when identity or readiness changes but not Offer order", () => {
    const p=fixture(), v=p.variants[0]; const a=hashProductFacts(buildProductFacts(p,v));
    v.offers.reverse(); expect(hashProductFacts(buildProductFacts(p,v))).toBe(a);
    v.offers[0].rating=null; expect(hashProductFacts(buildProductFacts(p,v))).not.toBe(a);
  });
  it.each(["title_only", "synthetic_fixture", "unknown_version", "conflict"])("does not let a valid Score authorize %s AI attributes", async (scenario) => {
    const original=attributes.observeCatalogAttributes;
    vi.spyOn(attributes,"observeCatalogAttributes").mockImplementation((p,id)=>{
      const e=original(p,id)!;
      if(scenario==="title_only") e.source="title_only";
      if(scenario==="synthetic_fixture") e.origin="synthetic_fixture";
      if(scenario==="unknown_version") e.schemaVersion=999;
      if(scenario==="conflict") e.variantAttributes={...e.variantAttributes,"phone.color":{state:"conflict"}};
      return e;
    });
    const p=fixture(),v=p.variants[0],f=buildProductFacts(p,v);
    expect(f.valueScore).not.toBeNull(); expect(f.admission?.eligible).toBe(false);
    expect(f.variant.color).toBeNull();
    const cache={get:vi.fn(),upsert:vi.fn()},generate=vi.fn();
    await getProductInsight(p,v,{cache,generate}); expect(cache.get).not.toHaveBeenCalled(); expect(generate).not.toHaveBeenCalled();
  });
  it("does not fall back to legacy hash keys and reuses identical admitted v2 cache", async () => {
    const p=fixture(),v=p.variants[0],f=buildProductFacts(p,v);
    const unversioned={...f}; delete unversioned.admission;
    const oldKey=hashProductFacts(unversioned),newKey=hashProductFacts(f);
    expect(newKey).not.toBe(oldKey);
    const legacy=fallbackInsight(f),generated={...legacy,verdict:"current admitted fixture"};
    const rows=new Map([[oldKey,legacy]]);
    const get=vi.fn(async (key:{factsHash:string})=>rows.get(key.factsHash)??null);
    const upsert=vi.fn(async (row:{factsHash:string;insight:typeof generated})=>{ rows.set(row.factsHash,row.insight); });
    const generate=vi.fn(async()=>generated);
    expect(await getProductInsight(p,v,{cache:{get,upsert},generate})).toEqual(generated);
    expect(await getProductInsight(p,v,{cache:{get,upsert},generate})).toEqual(generated);
    expect(generate).toHaveBeenCalledTimes(1); expect(upsert).toHaveBeenCalledTimes(1);
    expect(get.mock.calls.every(([key])=>key.factsHash===newKey)).toBe(true);
    expect(rows.has(oldKey)).toBe(true);
    v.offers.forEach((o)=>{o.source="unknown";});
    await getProductInsight(p,v,{cache:{get,upsert},generate}); expect(get).toHaveBeenCalledTimes(2);
  });
  it("changes the key for selected Variant and Offer identity but ignores decimal presentation", () => {
    const p=fixture(),v=p.variants[0]; const hash=hashProductFacts(buildProductFacts(p,v));
    v.storage=v.storage.replace("GB",".0GB");
    expect(hashProductFacts(buildProductFacts(p,v))).toBe(hash);
    v.offers[0].id="own-new-record"; expect(hashProductFacts(buildProductFacts(p,v))).not.toBe(hash);
    expect(hashProductFacts(buildProductFacts(p,p.variants[1]))).not.toBe(hash);
  });
  it("rejects unknown category and does not infer live provider indicators", () => {
    const p=fixture(); (p as {category:string}).category="unknown";
    expect(buildProductFacts(p,p.variants[0]).admission?.eligible).toBe(false);
    const q=fixture(); q.variants[0].offers.forEach((o)=>{o.source="live_platform";});
    const f=buildProductFacts(q,q.variants[0]); expect(f.offers).toEqual([]); expect(f.lowestPrice).toBeNull();
  });
});
