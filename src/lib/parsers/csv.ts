import Papa from "papaparse";
import { parseIndianDate } from "../dates";
import { parseAmountToPaise } from "../money";
import type { BankId, ParsedTransaction } from "../types";
import { normaliseHeader, PROFILES, type BankProfile } from "./profiles";

export interface ParseResult {
  bank: BankId;
  transactions: ParsedTransaction[];
  /** Data rows we couldn't make sense of, kept so the UI can show them */
  skipped: { row: number; reason: string; cells: string[] }[];
}

export class StatementParseError extends Error {}

type ColumnMap = Partial<Record<keyof Omit<BankProfile, "id" | "name">, number>>;

function findColumn(headers: string[], aliases: string[] | undefined): number | undefined {
  if (!aliases) return undefined;
  for (const alias of aliases) {
    const idx = headers.indexOf(normaliseHeader(alias));
    if (idx !== -1) return idx;
  }
  return undefined;
}

function mapColumns(headers: string[], profile: BankProfile): ColumnMap | null {
  const map: ColumnMap = {
    date: findColumn(headers, profile.date),
    description: findColumn(headers, profile.description),
    debit: findColumn(headers, profile.debit),
    credit: findColumn(headers, profile.credit),
    amount: findColumn(headers, profile.amount),
    drCr: findColumn(headers, profile.drCr),
    balance: findColumn(headers, profile.balance),
    reference: findColumn(headers, profile.reference),
  };
  const hasAmounts = (map.debit !== undefined && map.credit !== undefined) || map.amount !== undefined;
  if (map.date === undefined || map.description === undefined || !hasAmounts) return null;
  return map;
}

/**
 * Statements usually start with several rows of account details before the
 * real header. Scan the first rows for one that matches a bank profile.
 */
export function detectHeader(
  rows: string[][],
  preferred?: BankId,
): { headerRow: number; profile: BankProfile; map: ColumnMap } | null {
  const profiles = preferred
    ? [...PROFILES].sort((a) => (a.id === preferred ? -1 : 1))
    : PROFILES;
  const limit = Math.min(rows.length, 40);
  for (let i = 0; i < limit; i++) {
    const headers = rows[i].map(normaliseHeader);
    for (const profile of profiles) {
      const map = mapColumns(headers, profile);
      if (map) return { headerRow: i, profile, map };
    }
  }
  return null;
}

const cell = (row: string[], idx: number | undefined) =>
  idx === undefined ? "" : (row[idx] ?? "").trim();

export function parseStatementCsv(text: string, preferredBank?: BankId): ParseResult {
  const { data } = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: true });
  return parseStatementRows(
    data.map((r) => r.map((c) => String(c ?? ""))),
    preferredBank,
  );
}

/**
 * Parse a statement that has already been split into rows of cells.
 * Shared by the CSV parser and the PDF table extractor.
 */
export function parseStatementRows(rows: string[][], preferredBank?: BankId): ParseResult {
  const detected = detectHeader(rows, preferredBank);
  if (!detected) {
    throw new StatementParseError(
      "Couldn't find a transaction header row. Is this a statement from a supported bank?",
    );
  }
  const { headerRow, profile, map } = detected;

  const transactions: ParsedTransaction[] = [];
  const skipped: ParseResult["skipped"] = [];

  for (let i = headerRow + 1; i < rows.length; i++) {
    const row = rows[i];
    // Separator rows like "********" (HDFC) or footer text
    if (row.every((c) => c.trim() === "" || /^[*\-=]+$/.test(c.trim()))) continue;

    const date = parseIndianDate(cell(row, map.date));
    if (!date) {
      // Footer rows ("Statement Summary", "Opening Balance" ...) end the table.
      if (transactions.length > 0 && /summary|opening balance|end of statement/i.test(row.join(" "))) break;
      skipped.push({ row: i + 1, reason: "Unrecognised date", cells: row });
      continue;
    }

    let amount: number | null;
    if (map.amount !== undefined) {
      amount = parseAmountToPaise(cell(row, map.amount));
      const flag = cell(row, map.drCr).toUpperCase();
      if (amount !== null && flag.startsWith("DR")) amount = -Math.abs(amount);
      if (amount !== null && flag.startsWith("CR")) amount = Math.abs(amount);
    } else {
      const debit = parseAmountToPaise(cell(row, map.debit));
      const credit = parseAmountToPaise(cell(row, map.credit));
      amount = debit ? -Math.abs(debit) : credit ? Math.abs(credit) : null;
    }
    if (amount === null || amount === 0) {
      skipped.push({ row: i + 1, reason: "No debit or credit amount", cells: row });
      continue;
    }

    transactions.push({
      date,
      description: cell(row, map.description).replace(/\s+/g, " "),
      amountPaise: amount,
      balancePaise: parseAmountToPaise(cell(row, map.balance)),
      reference: cell(row, map.reference).replace(/^0+$/, "") || null,
      bank: profile.id,
    });
  }

  return { bank: profile.id, transactions, skipped };
}
