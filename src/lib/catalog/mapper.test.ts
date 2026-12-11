import { describe, expect, it } from "vitest";
import { mapCatalog } from "./mapper";

describe("mapCatalog", () => {
  it("does not leak additive database columns into the legacy Product DTO", () => {
    const row = { id: "p", slug: "p", brand: "品牌", name: "手机", category: "phone" as const, description: "d", image: "", specs: {}, attributes: { unexpected: "untrusted" }, attribute_schema_version: 99 };
    const [product] = mapCatalog([row], [], []);
    expect(product).not.toHaveProperty("attributes");
    expect(product).not.toHaveProperty("attribute_schema_version");
    expect(product).toEqual({ id: "p", slug: "p", brand: "品牌", name: "手机", category: "phone", description: "d", image: "", specs: {}, variants: [] });
  });
  it("preserves product, variant, and offer relationships", () => {
    const [product] = mapCatalog([{ id:"p",slug:"phone",brand:"品牌",name:"手机",category:"phone",description:"d",image:"i",specs:{} }], [{ id:"v",product_id:"p",storage:"256GB",color:"黑色",region:"国行",condition:"全新",performance:80 }], [{ id:"o",variant_id:"v",platform:"京东",seller:"店铺",title:"标题",price:1,original_price:null,rating:4.5,sales:2,shipping:"免运费",warranty:"联保",url:"#",updated_at:"2026-01-01T00:00:00Z",match_confidence:.9,source:"catalog" }]);
    expect(product.variants[0].offers[0]).toMatchObject({ variantId:"v", price:1, originalPrice:undefined, source:"catalog" });
  });

  it("preserves absent marketplace facts as null instead of inventing zeroes or placeholder text", () => {
    const [product] = mapCatalog(
      [{ id:"p",slug:"phone",brand:"品牌",name:"手机",category:"phone",description:"d",image:"i",specs:{} }],
      [{ id:"v",product_id:"p",storage:"256GB",color:"黑色",region:"国行",condition:"全新",performance:80 }],
      [{ id:"o",variant_id:"v",platform:"京东",seller:"店铺",title:"标题",price:1,original_price:null,rating:null,sales:null,shipping:null,warranty:null,url:"#",updated_at:"2026-01-01T00:00:00Z",match_confidence:.9,source:"unknown" }],
    );

    expect(product.variants[0].offers[0]).toMatchObject({
      rating: null,
      sales: null,
      shipping: null,
      warranty: null,
      source: "unknown",
    });
  });

  it("fails closed to unknown for an unrecognized persisted source", () => {
    const [product] = mapCatalog(
      [{ id:"p",slug:"phone",brand:"品牌",name:"手机",category:"phone",description:"d",image:"i",specs:{} }],
      [{ id:"v",product_id:"p",storage:"256GB",color:"黑色",region:"国行",condition:"全新",performance:80 }],
      [{ id:"o",variant_id:"v",platform:"京东",seller:"店铺",title:"标题",price:1,original_price:null,rating:null,sales:null,shipping:null,warranty:null,url:"#",updated_at:"2026-01-01T00:00:00Z",match_confidence:.9,source:"future-unrecognized-source" }],
    );

    expect(product.variants[0].offers[0].source).toBe("unknown");
  });
});
