import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { compileRule, RuleValidationError, validateRule } from "../rules";

process.env.KHARCHA_DB = ":memory:";

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, "../../../fixtures", name), "utf8");

describe("validateRule", () => {
  const base = { pattern: "landlord@okhdfcbank", matchType: "contains", category: "Rent", direction: "debit" };

  it("accepts a valid rule", () => {
    expect(validateRule(base)).toEqual({
      pattern: "landlord@okhdfcbank",
      matchType: "contains",
      category: "Rent",
      direction: "debit",
    });
  });

  it("rejects empty patterns, unknown categories and broken regexes", () => {
    expect(() => validateRule({ ...base, pattern: "   " })).toThrow(RuleValidationError);
    expect(() => validateRule({ ...base, category: "Gambling" })).toThrow(RuleValidationError);
    expect(() => validateRule({ ...base, matchType: "regex", pattern: "(unclosed" })).toThrow(/regular expression/);
    expect(() => validateRule({ ...base, pattern: "x".repeat(201) })).toThrow(RuleValidationError);
  });

  it("defaults unknown direction to both", () => {
    expect(validateRule({ ...base, direction: "sideways" }).direction).toBeNull();
  });
});

describe("compileRule", () => {
  it("escapes 'contains' patterns so special characters are literal", () => {
    const rule = compileRule({ pattern: "A.B (PVT)", matchType: "contains", category: "Other", direction: null });
    expect(rule.pattern.test("paid to a.b (pvt) ltd")).toBe(true);
    expect(rule.pattern.test("paid to AxB PVT")).toBe(false);
  });
});

describe("rules in the database", async () => {
  const db = await import("../db");
  const { enrich } = await import("../enrich");
  const { parseStatementCsv } = await import("../parsers/csv");

  beforeAll(() => {
    const r = parseStatementCsv(fixture("hdfc-sample.csv"));
    db.saveImport("hdfc-sample.csv", r.bank, enrich(r.transactions), 0);
  });

  const categoryOf = (counterparty: string) =>
    db.allTransactions().filter((t) => t.counterparty === counterparty).map((t) => t.category);

  it("re-categorises past transactions when a rule is added and reverts on delete", () => {
    expect(categoryOf("RAHUL SHARMA")).toEqual(["Transfers"]);

    const id = db.addRule({ pattern: "9876543210@ybl", matchType: "contains", category: "Food & Dining", direction: "debit" });
    expect(db.recategorizeAll()).toBe(1);
    expect(categoryOf("RAHUL SHARMA")).toEqual(["Food & Dining"]);

    db.deleteRule(id);
    expect(db.recategorizeAll()).toBe(1);
    expect(categoryOf("RAHUL SHARMA")).toEqual(["Transfers"]);
  });

  it("user rules override built-in rules, and newer rules win", () => {
    db.addRule({ pattern: "SWIGGY", matchType: "contains", category: "Other", direction: null });
    db.addRule({ pattern: "swiggy@", matchType: "contains", category: "Groceries", direction: null });
    db.recategorizeAll();
    expect(new Set(categoryOf("SWIGGY"))).toEqual(new Set(["Groceries"]));
  });

  it("respects direction", () => {
    db.addRule({ pattern: "AMAZON", matchType: "contains", category: "Shopping", direction: "debit" });
    db.recategorizeAll();
    expect(categoryOf("AMAZON PAY")).toEqual(["Refunds & Cashback"]);
  });

  it("never overrides categories set by hand", () => {
    const uber = db.allTransactions().find((t) => t.counterparty === "UBER INDIA")!;
    db.setCategory(uber.hash, "Health");
    db.addRule({ pattern: "UBER", matchType: "contains", category: "Shopping", direction: null });
    db.recategorizeAll();
    expect(categoryOf("UBER INDIA")).toEqual(["Health"]);
  });

  it("counts matches for the rules list", () => {
    expect(db.countMatches({ pattern: "ZERODHA", matchType: "contains", category: "Investments", direction: null })).toBe(3);
  });
});
