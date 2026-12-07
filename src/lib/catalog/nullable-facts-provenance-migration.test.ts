import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { OFFER_PROVENANCE_KINDS } from "./provenance-contract";

const migrationPath = resolve(
  process.cwd(),
  "supabase/migrations/20261206122826_make_offer_facts_nullable_and_add_history_provenance.sql",
);

function migrationSql(): string {
  expect(existsSync(migrationPath)).toBe(true);
  return readFileSync(migrationPath, "utf8");
}

describe("nullable facts and durable provenance migration", () => {
  it("makes optional offer facts nullable while retaining range checks", () => {
    const sql = migrationSql();

    expect(sql).toMatch(/alter\s+column\s+rating\s+drop\s+not\s+null/i);
    expect(sql).toMatch(/alter\s+column\s+sales\s+drop\s+not\s+null/i);
    expect(sql).toMatch(/alter\s+column\s+shipping\s+drop\s+not\s+null/i);
    expect(sql).toMatch(/alter\s+column\s+warranty\s+drop\s+not\s+null/i);
    expect(sql).not.toMatch(/drop\s+constraint[^;]*(rating|sales)/i);
  });

  it("uses a canonical offer source whitelist and only backfills the exact legacy seed fingerprint", () => {
    const sql = migrationSql();

    expect(sql).toMatch(/alter\s+column\s+source\s+set\s+default\s+'unknown'/i);
    for (const source of OFFER_PROVENANCE_KINDS) {
      expect(sql).toContain(`'${source}'`);
    }
    expect(sql).toContain("legacy:");
    expect(sql).toContain("品牌旗舰店");
    expect(sql).toContain("官方旗舰店");
    expect(sql).toContain("百亿补贴");
    expect(sql).not.toMatch(/update\s+public\.offers\s+set\s+source\s*=\s*'seed'\s*;/i);
  });

  it("adds canonical price-history provenance without changing price values", () => {
    const sql = migrationSql();

    expect(sql).toMatch(/alter\s+table\s+public\.price_history\s+add\s+column\s+source\s+text/i);
    expect(sql).toMatch(/source\s+set\s+default\s+'unknown'/i);
    expect(sql).toMatch(/source\s+set\s+not\s+null/i);
    expect(sql).not.toMatch(/update\s+public\.price_history\s+set\s+price\s*=/i);
  });

  it("backfills only the 15 exact legacy seed-history fixture identities", () => {
    const sql = migrationSql();

    for (const externalOfferId of [
      "mock-iphone-16-pro-01",
      "mock-iphone-16-pro-02",
      "mock-iphone-16-pro-03",
      "mock-iphone-16-pro-04",
      "mock-iphone-16-pro-05",
      "mock-iphone-16-01",
      "mock-iphone-16-02",
      "mock-iphone-16-03",
      "mock-iphone-16-04",
      "mock-iphone-16-05",
      "mock-xiaomi-15-01",
      "mock-xiaomi-15-02",
      "mock-xiaomi-15-03",
      "mock-xiaomi-15-04",
      "mock-xiaomi-15-05",
    ]) {
      expect(sql).toContain(externalOfferId);
    }
    expect(sql).not.toContain("mock-apple-iphone");
  });
});
