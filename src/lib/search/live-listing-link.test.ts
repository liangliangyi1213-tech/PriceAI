import { describe, expect, it } from "vitest";
import { safeTaobaoListingLink } from "./live-listing-link";

describe("platform listing link boundary", () => {
  it("accepts a known HTTPS listing host", () => {
    expect(safeTaobaoListingLink("https://s.click.taobao.com/test")).toBe("https://s.click.taobao.com/test");
  });
  it.each([null, "javascript:alert(1)", "http://item.taobao.com/item", "https://item.taobao.com.evil.test/item", "https://user:pass@item.taobao.com/item", "https://item.taobao.com:8443/item"])("rejects unsupported link %s", (url) => {
    expect(safeTaobaoListingLink(url)).toBeNull();
  });
});
