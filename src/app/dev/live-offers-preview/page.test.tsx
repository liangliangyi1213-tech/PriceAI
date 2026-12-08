import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
import Preview from "./page";

afterEach(() => vi.unstubAllEnvs());
describe("development live offer fixture preview", () => {
  it.each(["production", "test"])("is inaccessible in %s", (mode) => {
    vi.stubEnv("NODE_ENV", mode);
    expect(() => Preview()).toThrow("NOT_FOUND");
  });
  it("renders clearly labelled fixtures only in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    const html = renderToStaticMarkup(Preview());
    expect(html).toContain("测试数据，非真实平台报价");
    expect(html).toContain("平台实时提示：近2小时已拼100+件");
    expect(html).toContain("平台提示：已拼1.2万+");
    expect(html).toContain("淘宝平台年销量指标：1万+");
    expect(html).toContain("近30天淘宝推广量：12,500");
    expect(html).toContain("商品级参考，具体规格待确认");
    expect(html).toContain("抓取时间");
    expect(html).toContain("店铺信息暂缺");
    expect(html).toContain("需满足活动/地区/领券等条件");
  });
});
