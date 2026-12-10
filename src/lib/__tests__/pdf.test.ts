import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseStatementCsv } from "../parsers/csv";
import { groupIntoLines, pagesToRows, parseStatementPdf, PdfPasswordError, type TextItem } from "../parsers/pdf";

const fixturePath = (name: string) => path.join(__dirname, "../../../fixtures", name);
const pdf = (name: string) => new Uint8Array(fs.readFileSync(fixturePath(name)));

describe("parseStatementPdf", () => {
  it("reads the same transactions from the PDF as from the CSV export", async () => {
    const fromPdf = await parseStatementPdf(pdf("hdfc-sample.pdf"));
    const fromCsv = parseStatementCsv(fs.readFileSync(fixturePath("hdfc-sample.csv"), "utf8"));

    expect(fromPdf.bank).toBe("hdfc");
    expect(fromPdf.skipped).toEqual([]);
    expect(fromPdf.transactions).toEqual(fromCsv.transactions);
  });

  it("stitches wrapped narrations back together", async () => {
    const { transactions } = await parseStatementPdf(pdf("hdfc-sample.pdf"));
    expect(transactions[0].description).toBe("SALARY CREDIT ACME TECHNOLOGIES PVT LTD JAN");
    expect(transactions[1].description).toBe("UPI-SWIGGY-swiggy@icici-ICIC0DC0099-600112345678-Order payment");
  });

  it("continues across pages with a repeated header, and ignores the footer", async () => {
    const { transactions } = await parseStatementPdf(pdf("hdfc-sample.pdf"));
    expect(transactions).toHaveLength(15);
    expect(transactions.at(-1)).toMatchObject({ date: "2026-03-18", amountPaise: 49900 });
  });

  it("asks for a password, rejects a wrong one, and opens with the right one", async () => {
    await expect(parseStatementPdf(pdf("hdfc-sample-locked.pdf"))).rejects.toMatchObject({
      constructor: PdfPasswordError,
      reason: "required",
    });
    await expect(parseStatementPdf(pdf("hdfc-sample-locked.pdf"), { password: "nope" })).rejects.toMatchObject({
      reason: "incorrect",
    });
    const { transactions } = await parseStatementPdf(pdf("hdfc-sample-locked.pdf"), { password: "test1234" });
    expect(transactions).toHaveLength(15);
  });

  it("rejects files that aren't PDFs", async () => {
    await expect(parseStatementPdf(new TextEncoder().encode("not a pdf"))).rejects.toThrow(/valid PDF/);
  });
});

describe("pagesToRows", () => {
  const item = (str: string, x0: number, y: number, size = 7): TextItem => ({
    str, x0, x1: x0 + str.length * size * 0.5, y, size,
  });

  it("assigns right-aligned amounts to the right column", () => {
    const lines = groupIntoLines([
      item("Date", 30, 700), item("Narration", 80, 700), item("Withdrawal Amt.", 300, 700),
      item("Deposit Amt.", 380, 700), item("Closing Balance", 450, 700),
      item("01/01/26", 30, 680), item("ZOMATO", 80, 680), item("250.00", 335, 680), item("9,750.00", 480, 680),
    ]);
    const [header, row] = pagesToRows([lines]);
    expect(header).toEqual(["Date", "Narration", "Withdrawal Amt.", "Deposit Amt.", "Closing Balance"]);
    expect(row).toEqual(["01/01/26", "ZOMATO", "250.00", "", "9,750.00"]);
  });

  it("explains when no table is found", () => {
    expect(() => pagesToRows([groupIntoLines([item("Hello", 30, 700)])])).toThrow(/scanned image/);
  });
});
