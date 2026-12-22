import { phones } from "@/data/phones";

/** Synthetic demonstration inputs; never a platform capability or authorization proof. */
export function consumerFixture() {
  const products = structuredClone([phones[0], phones[2]]);
  products.forEach((product) => { product.image = ""; });
  products[0].variants[1].offers.forEach((offer) => { offer.price = 6500; offer.source = "mock"; offer.url = "#"; });
  products[0].variants.push({ ...structuredClone(products[0].variants[1]), id: "offline-unpriced-variant", offers: [] });
  products[1].variants.forEach((variant) => variant.offers.forEach((offer) => { offer.source = "platform_sync"; offer.url = "#"; }));
  return products;
}
