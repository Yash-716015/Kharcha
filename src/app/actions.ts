"use server";

import { revalidatePath } from "next/cache";
import { CATEGORIES } from "@/lib/categorize";
import { saveImport, setCategory } from "@/lib/db";
import { enrich } from "@/lib/enrich";
import { parseStatementCsv, StatementParseError } from "@/lib/parsers/csv";
import type { BankId } from "@/lib/types";

export interface ImportState {
  ok: boolean;
  message: string;
  details?: { bank: string; parsed: number; inserted: number; duplicates: number; skipped: number };
}

const MAX_BYTES = 5 * 1024 * 1024;

export async function importStatement(_prev: ImportState | null, form: FormData): Promise<ImportState> {
  const file = form.get("file");
  const bank = (form.get("bank") as string) || undefined;

  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a CSV file first." };
  if (file.size > MAX_BYTES) return { ok: false, message: "File is larger than 5 MB." };
  if (!/\.csv$/i.test(file.name)) {
    return { ok: false, message: "Only CSV is supported right now. Export your statement as CSV from netbanking." };
  }

  try {
    const result = parseStatementCsv(await file.text(), bank as BankId | undefined);
    const txs = enrich(result.transactions);
    const inserted = saveImport(file.name, result.bank, txs, result.skipped.length);
    revalidatePath("/");
    return {
      ok: true,
      message: `Imported ${inserted} new transactions.`,
      details: {
        bank: result.bank,
        parsed: txs.length,
        inserted,
        duplicates: txs.length - inserted,
        skipped: result.skipped.length,
      },
    };
  } catch (err) {
    if (err instanceof StatementParseError) return { ok: false, message: err.message };
    console.error(err);
    return { ok: false, message: "Something went wrong while importing. Check the server logs." };
  }
}

export async function updateCategory(hash: string, category: string): Promise<void> {
  if (!(CATEGORIES as readonly string[]).includes(category)) throw new Error("Unknown category");
  setCategory(hash, category);
  revalidatePath("/");
}
