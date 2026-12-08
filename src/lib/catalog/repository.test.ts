import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({
  getSupabase: vi.fn(() => { throw new Error("catalog transport unavailable"); }),
  isSupabaseConfigured: vi.fn(() => true),
}));

import { getProducts } from "./repository";

describe("production Catalog failure boundary", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("fails closed instead of returning the development Mock catalog", async () => {
    vi.stubEnv("NODE_ENV", "production");

    await expect(getProducts()).rejects.toThrow("catalog transport unavailable");
  });
});
