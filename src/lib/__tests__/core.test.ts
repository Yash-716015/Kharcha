import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { categorize } from "../categorize";
import { parseIndianDate } from "../dates";
import { enrich } from "../enrich";
import { parseAmountToPaise } from "../money";
import { parseStatementCsv } from "../parsers/csv";
import { detectRecurring } from "../recurring";
import { parseUpi } from "../upi";

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, "../../../fixtures", name), "utf8");

describe("parseAmountToPaise", () => {
  it.each([
    ["1,23,456.78", 12345678],
    ["85,000.00", 8500000],
    ["312.5", 31250],
    ["₹ 99", 9900],
    ["(500.00)", -50000],
    ["1,000.00 Dr", -100000],
    ["", null],
    ["-", null],
  ])("%s -> %s", (input, expected) => {
    expect(parseAmountToPaise(input)).toBe(expected);
  });

  it("avoids floating point error", () => {
    expect(parseAmountToPaise("0.29")).toBe(29);
    expect(parseAmountToPaise("1.10")).toBe(110);
  });
});

describe("parseIndianDate", () => {
  it.each([
    ["05/04/24", "2024-04-05"],
    ["05-04-2024", "2024-04-05"],
    ["5 Apr 2024", "2024-04-05"],
    ["05-Apr-24", "2024-04-05"],
    ["2024-04-05", "2024-04-05"],
    ["31/02/24", null],
    ["Opening Balance", null],
  ])("%s -> %s", (input, expected) => {
    expect(parseIndianDate(input)).toBe(expected);
  });
});

describe("parseUpi", () => {
  it("parses HDFC-style narration", () => {
    expect(parseUpi("UPI-SWIGGY-swiggy@icici-ICIC0DC0099-600112345678-Order payment")).toEqual({
      name: "SWIGGY",
      vpa: "swiggy@icici",
      rrn: "600112345678",
      note: "Order payment",
    });
  });

  it("parses SBI-style narration", () => {
    const upi = parseUpi("TO TRANSFER-UPI/DR/600212345678/ZOMATO/YESB/zomato@ybl/Paym");
    expect(upi).toMatchObject({ name: "ZOMATO", vpa: "zomato@ybl", rrn: "600212345678" });
  });

  it("returns null for non-UPI rows", () => {
    expect(parseUpi("NEFT CR-HDFC0000001-ACME")).toBeNull();
  });
});

describe("parseStatementCsv", () => {
  it("detects HDFC, skips preamble and separator rows, stops at summary", () => {
    const { bank, transactions, skipped } = parseStatementCsv(fixture("hdfc-sample.csv"));
    expect(bank).toBe("hdfc");
    expect(transactions).toHaveLength(15);
    expect(skipped).toHaveLength(0);
    expect(transactions[0]).toMatchObject({ date: "2026-01-01", amountPaise: 8500000 });
    expect(transactions[1]).toMatchObject({ date: "2026-01-02", amountPaise: -45600 });
  });

  it("detects SBI with month-name dates", () => {
    const { bank, transactions } = parseStatementCsv(fixture("sbi-sample.csv"));
    expect(bank).toBe("sbi");
    expect(transactions.map((t) => t.amountPaise)).toEqual([-52000, 750000, -183000]);
  });

  it("throws a helpful error on unknown formats", () => {
    expect(() => parseStatementCsv("foo,bar\n1,2")).toThrow(/header row/);
  });
});

describe("categorize", () => {
  const tx = (description: string, amountPaise = -10000) => ({
    date: "2026-01-01", description, amountPaise, balancePaise: null, reference: null, bank: "hdfc" as const,
  });

  it("uses merchant rules", () => {
    const d = "UPI-SWIGGY-swiggy@icici-ICIC0DC0099-600112345678-x";
    expect(categorize(tx(d), parseUpi(d))).toBe("Food & Dining");
  });

  it("keeps Swiggy Instamart out of Food", () => {
    expect(categorize(tx("UPI-SWIGGY INSTAMART-x@icici"), null)).toBe("Groceries");
  });

  it("treats phone-number VPAs as transfers", () => {
    const d = "UPI-RAHUL SHARMA-9876543210@ybl-YESB0YBLUPI-600112345680-Dinner";
    expect(categorize(tx(d), parseUpi(d))).toBe("Transfers");
  });

  it("respects direction", () => {
    expect(categorize(tx("AMAZON REFUND", 49900), null)).toBe("Refunds & Cashback");
  });
});

describe("dedupe", () => {
  it("re-importing the same statement yields identical hashes", () => {
    const a = enrich(parseStatementCsv(fixture("hdfc-sample.csv")).transactions);
    const b = enrich(parseStatementCsv(fixture("hdfc-sample.csv")).transactions);
    expect(a.map((t) => t.hash)).toEqual(b.map((t) => t.hash));
    expect(new Set(a.map((t) => t.hash)).size).toBe(a.length);
  });

  it("keeps two identical same-day transactions distinct", () => {
    const row = { date: "2026-01-01", description: "UPI-CHAI-x@ybl", amountPaise: -2000, balancePaise: null, reference: null, bank: "sbi" as const };
    const [a, b] = enrich([row, { ...row }]);
    expect(a.hash).not.toBe(b.hash);
  });
});

describe("detectRecurring", () => {
  it("finds monthly Netflix and SIP but not one-off spends", () => {
    const txs = enrich(parseStatementCsv(fixture("hdfc-sample.csv")).transactions);
    const found = detectRecurring(txs);
    const names = found.map((r) => r.counterparty);
    expect(names).toContain("ZERODHA BROKING");
    expect(names.some((n) => n.includes("NETFLIX"))).toBe(true);
    expect(names).not.toContain("SWIGGY");
    expect(found.every((r) => r.cadence === "monthly")).toBe(true);
  });
});
