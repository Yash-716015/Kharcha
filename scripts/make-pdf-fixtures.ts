/**
 * Generate synthetic PDF statements for tests from fixtures/hdfc-sample.csv.
 *   npx tsx scripts/make-pdf-fixtures.ts
 *
 * The output mimics what makes real statement PDFs awkward to parse:
 * account details above the table, narrations that wrap onto several lines,
 * right-aligned amounts, a page break with the header repeated, a footer,
 * and a password-protected copy.
 */
import fs from "node:fs";
import path from "node:path";
import Papa from "papaparse";
import PDFDocument from "pdfkit";

const FIXTURES = path.join(process.cwd(), "fixtures");

const COLUMNS = [
  { title: "Date", x: 30, width: 45, align: "left" },
  { title: "Narration", x: 78, width: 150, align: "left" },
  { title: "Chq./Ref.No.", x: 232, width: 80, align: "left" },
  { title: "Value Dt", x: 315, width: 45, align: "left" },
  { title: "Withdrawal Amt.", x: 362, width: 68, align: "right" },
  { title: "Deposit Amt.", x: 432, width: 62, align: "right" },
  { title: "Closing Balance", x: 496, width: 70, align: "right" },
] as const;

const ROWS_PER_PAGE = 8;

function render(file: string, rows: string[][], password?: string) {
  const doc = new PDFDocument({
    size: "A4",
    margin: 30,
    ...(password ? { userPassword: password, ownerPassword: password + "-owner", pdfVersion: "1.7" as const } : {}),
  });
  doc.pipe(fs.createWriteStream(path.join(FIXTURES, file)));
  doc.font("Helvetica");

  const header = (y: number) => {
    doc.font("Helvetica-Bold").fontSize(7);
    for (const c of COLUMNS) doc.text(c.title, c.x, y, { width: c.width, align: c.align, lineBreak: false });
    doc.font("Helvetica");
    return y + 14;
  };

  const preamble = () => {
    doc.fontSize(12).text("SAMPLE BANK STATEMENT", 30, 30);
    doc.fontSize(8).text("Account Branch : SAMPLE BRANCH", 30, 50);
    doc.text("Account No : 00000000000000", 30, 62);
    doc.text("Statement From : 01/01/26 To : 31/03/26", 30, 74);
    return header(100);
  };

  let y = preamble();
  rows.forEach((row, i) => {
    if (i > 0 && i % ROWS_PER_PAGE === 0) {
      doc.addPage();
      doc.fontSize(8).text(`Page ${Math.floor(i / ROWS_PER_PAGE) + 1}`, 30, 30);
      y = header(50);
    }
    doc.fontSize(7);
    let rowHeight = 0;
    COLUMNS.forEach((c, ci) => {
      const value = row[ci] ?? "";
      const h = doc.heightOfString(value, { width: c.width });
      doc.text(value, c.x, y, { width: c.width, align: c.align });
      rowHeight = Math.max(rowHeight, h);
    });
    y += rowHeight + 6;
  });

  doc.fontSize(8).text("STATEMENT SUMMARY :-", 30, y + 20);
  doc.text("Opening Balance        Dr Count   Cr Count", 30, y + 32);
  doc.end();
}

const csv = fs.readFileSync(path.join(FIXTURES, "hdfc-sample.csv"), "utf8");
const all = Papa.parse<string[]>(csv, { skipEmptyLines: true }).data;
const start = all.findIndex((r) => r[0] === "Date") + 1;
const rows = all.slice(start).filter((r) => /^\d{2}\/\d{2}\/\d{2}$/.test(r[0]));

render("hdfc-sample.pdf", rows);
render("hdfc-sample-locked.pdf", rows, "test1234");
console.log(`Wrote ${rows.length} rows to hdfc-sample.pdf and hdfc-sample-locked.pdf (password: test1234)`);
