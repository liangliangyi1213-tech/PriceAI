/** Only known platform listing and affiliate hosts may produce a consumer CTA. */
export function safeTaobaoListingLink(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const hosts = new Set(["s.click.taobao.com", "item.taobao.com", "detail.tmall.com", "click.simba.taobao.com"]);
    return url.protocol === "https:" && !url.username && !url.password
      && !url.port && hosts.has(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}
