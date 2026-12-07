export type Platform = string;
export interface Offer { id:string; variantId:string; platform:Platform; seller:string; title:string; price:number; originalPrice?:number; rating:number|null; sales:number|null; shipping:string|null; warranty:string|null; url:string; updatedAt:string; matchConfidence:number; source?:string }
export interface ProductVariant { id:string; productId:string; storage:string; color:string; region:string; condition:"全新"|"二手"|"官翻"; performance:number; offers:Offer[] }
export interface Product { id:string; slug:string; brand:string; name:string; category:"phone"; description:string; image:string; specs:Record<string,string>; variants:ProductVariant[] }
