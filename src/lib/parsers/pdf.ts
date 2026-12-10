import { parseIndianDate } from "../dates";
import type { BankId } from "../types";
import { detectHeader, parseStatementRows, StatementParseError, type ParseResult } from "./csv";

/**
 * PDF statement import.
 *
 * A PDF has no tables, only pieces of text drawn at x/y positions. To get the
 * transactions back we:
 *   1. extract every text item with its position (pdfjs),
 *   2. group items into visual lines by their y position,
 *   3. find the header line ("Date  Narration  ...  Closing Balance") using the
 *      same bank profiles as the CSV parser,
 *   4. turn the header's positions into column boundaries and drop each text
 *      item into a column,
 *   5. stitch wrapped narrations (lines with no date) back onto the row above,
 *   6. hand the resulting rows to the shared statement parser.
 */

export interface TextItem {
  str: string;
  x0: number;
  x1: number;
  /** Baseline y. PDF coordinates: larger y is higher on the page. */
  y: number;
  size: number;
}

export interface Line {
  y: number;
  size: number;
  items: TextItem[];
}

export type PdfPage = Line[];

export class PdfPasswordError extends Error {
  constructor(public readonly reason: "required" | "incorrect") {
    super(
      reason === "required"
        ? "This PDF is password-protected. Enter the statement password to import it."
        : "That password didn't work. Check the statement password and try again.",
    );
  }
}

export const MAX_PAGES = 100;

// ---------------------------------------------------------------------------
// 1–2. Extraction and line grouping
// ---------------------------------------------------------------------------

export function groupIntoLines(items: TextItem[]): Line[] {
  const sorted = items
    .filter((i) => i.str.trim() !== "")
    .sort((a, b) => b.y - a.y || a.x0 - b.x0);

  const lines: Line[] = [];
  for (const item of sorted) {
    const line = lines.find((l) => Math.abs(l.y - item.y) <= Math.max(l.size, item.size) * 0.4);
    if (line) {
      line.items.push(item);
      line.size = Math.max(line.size, item.size);
    } else {
      lines.push({ y: item.y, size: item.size, items: [item] });
    }
  }
  for (const line of lines) line.items.sort((a, b) => a.x0 - b.x0);
  return lines.sort((a, b) => b.y - a.y);
}

/** Load a PDF and return its text, grouped into lines, page by page. */
export async function extractPdfPages(data: Uint8Array, password?: string): Promise<PdfPage[]> {
  // Loaded lazily: pdfjs is large and only needed for PDF imports.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

  const task = pdfjs.getDocument({
    // pdfjs takes ownership of (detaches) the buffer it is given.
    data: new Uint8Array(data),
    password: password || undefined,
    verbosity: pdfjs.VerbosityLevel.ERRORS,
  });

  let doc;
  try {
    doc = await task.promise;
  } catch (err) {
    await task.destroy();
    if (err instanceof Error && err.name === "PasswordException") {
      const code = (err as Error & { code?: number }).code;
      throw new PdfPasswordError(code === pdfjs.PasswordResponses.INCORRECT_PASSWORD ? "incorrect" : "required");
    }
    if (err instanceof Error && err.name === "InvalidPDFException") {
      throw new StatementParseError("This file doesn't look like a valid PDF.");
    }
    throw err;
  }

  try {
    if (doc.numPages > MAX_PAGES) {
      throw new StatementParseError(`This PDF has ${doc.numPages} pages. Import at most ${MAX_PAGES} at a time.`);
    }
    const pages: PdfPage[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const items: TextItem[] = [];
      for (const it of content.items) {
        if (!("str" in it)) continue;
        const [a, b, , , x, y] = it.transform as number[];
        const size = it.height || Math.hypot(a, b) || 1;
        items.push({ str: it.str, x0: x, x1: x + it.width, y, size });
      }
      pages.push(groupIntoLines(items));
      page.cleanup();
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

// ---------------------------------------------------------------------------
// 3–5. Turning positioned lines into table rows
// ---------------------------------------------------------------------------

interface Chunk {
  text: string;
  x0: number;
  x1: number;
}

/** Merge items that are part of the same phrase (e.g. "Withdrawal" + "Amt."). */
function chunksOf(line: Line, gapFactor: number): Chunk[] {
  const chunks: Chunk[] = [];
  for (const item of line.items) {
    const last = chunks[chunks.length - 1];
    const gap = last ? item.x0 - last.x1 : Infinity;
    if (last && gap < line.size * gapFactor) {
      last.text += (gap > line.size * 0.15 ? " " : "") + item.str.trim();
      last.x1 = Math.max(last.x1, item.x1);
    } else {
      chunks.push({ text: item.str.trim(), x0: item.x0, x1: item.x1 });
    }
  }
  return chunks;
}

const headerChunks = (line: Line) => chunksOf(line, 0.6);

function isHeader(line: Line, bank?: BankId): boolean {
  return detectHeader([headerChunks(line).map((c) => c.text)], bank) !== null;
}

/** Midpoints between neighbouring header cells. */
function boundariesFrom(header: Chunk[]): number[] {
  return header.slice(0, -1).map((c, i) => (c.x1 + header[i + 1].x0) / 2);
}

function columnFor(item: TextItem, bounds: number[]): number {
  const centre = (item.x0 + item.x1) / 2;
  const idx = bounds.findIndex((b) => centre < b);
  return idx === -1 ? bounds.length : idx;
}

function cellsFor(line: Line, bounds: number[]): string[] {
  const cells: string[] = new Array(bounds.length + 1).fill("");
  const lastX1: number[] = new Array(bounds.length + 1).fill(-Infinity);
  for (const item of line.items) {
    const col = columnFor(item, bounds);
    const text = item.str.trim();
    if (!text) continue;
    const gap = item.x0 - lastX1[col];
    cells[col] += cells[col] && gap > line.size * 0.15 ? " " + text : text;
    lastX1[col] = item.x1;
  }
  return cells;
}

/** "UPI-SWIGGY-swiggy@icici-" + "ICIC0..." joins without a space; words get one. */
function joinWrapped(a: string, b: string): string {
  if (!a) return b;
  if (!b) return a;
  return /[-/]$/.test(a) ? a + b : `${a} ${b}`;
}

const FOOTER_RE = /statement summary|end of statement|^opening balance|^page \d+ of \d+$/i;

export function pagesToRows(pages: PdfPage[], preferredBank?: BankId): string[][] {
  let headerCells: string[] | null = null;
  let dateCol = 0;
  let bounds: number[] | null = null;
  const rows: string[][] = [];

  for (const page of pages) {
    let current: string[] | null = null;
    let lastY = 0;
    let lastSize = 0;
    let inTable = bounds !== null; // a page without its own header continues the table

    for (const line of page) {
      if (isHeader(line, preferredBank)) {
        const chunks = headerChunks(line);
        bounds = boundariesFrom(chunks);
        if (!headerCells) {
          headerCells = chunks.map((c) => c.text);
          const detected = detectHeader([headerCells], preferredBank)!;
          dateCol = detected.map.date ?? 0;
        }
        inTable = true;
        current = null;
        continue;
      }
      if (!inTable || !bounds) continue;

      const text = line.items.map((i) => i.str).join(" ").trim();
      if (FOOTER_RE.test(text)) {
        inTable = false;
        current = null;
        continue;
      }

      const cells = cellsFor(line, bounds);
      if (parseIndianDate(cells[dateCol] ?? "")) {
        current = cells;
        rows.push(current);
        lastY = line.y;
        lastSize = line.size;
      } else if (current && !cells[dateCol] && lastY - line.y < Math.max(lastSize, line.size) * 2.5) {
        // A wrapped narration (or other cell) continuing the row above.
        cells.forEach((c, i) => (current![i] = joinWrapped(current![i] ?? "", c)));
        lastY = line.y;
      } else {
        current = null;
      }
    }
  }

  if (!headerCells) {
    throw new StatementParseError(
      "Couldn't find the transaction table in this PDF. If it's a scanned image rather than a downloaded statement, it can't be read yet.",
    );
  }
  return [headerCells, ...rows];
}

// ---------------------------------------------------------------------------
// 6. Entry point
// ---------------------------------------------------------------------------

export async function parseStatementPdf(
  data: Uint8Array,
  opts: { password?: string; preferredBank?: BankId } = {},
): Promise<ParseResult> {
  const pages = await extractPdfPages(data, opts.password);
  return parseStatementRows(pagesToRows(pages, opts.preferredBank), opts.preferredBank);
}
