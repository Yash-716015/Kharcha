import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

process.env.KHARCHA_DB = ":memory:";

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, "../../../fixtures", name), "utf8");

describe("db", async () => {
  const db = await import("../db");
  const { enrich } = await import("../enrich");
  const { parseStatementCsv } = await import("../parsers/csv");

  const load = () => {
    const r = parseStatementCsv(fixture("hdfc-sample.csv"));
    return db.saveImport("hdfc-sample.csv", r.bank, enrich(r.transactions), 0);
  };

  beforeAll(() => {
    expect(load()).toBe(15);
  });

  it("is idempotent across re-imports", () => {
    expect(load()).toBe(0);
    expect(db.allTransactions()).toHaveLength(15);
  });

  it("summarises a month", () => {
    expect(db.monthSummary("2026-01")).toEqual({ inPaise: 8500000, outPaise: 1545750 });
    expect(db.availableMonths()).toEqual(["2026-03", "2026-02", "2026-01"]);
  });

  it("keeps manual category overrides on re-import", () => {
    const tx = db.listTransactions({ month: "2026-02" }).find((t) => t.counterparty === "UBER INDIA")!;
    db.setCategory(tx.hash, "Other");
    load();
    expect(db.allTransactions().find((t) => t.hash === tx.hash)!.category).toBe("Other");
  });
});
