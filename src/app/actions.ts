"use server";

import { revalidatePath } from "next/cache";
import { CATEGORIES } from "@/lib/categorize";
import { addRule, deleteRule, recategorizeAll, saveImport, setCategory, userRules } from "@/lib/db";
import { enrich } from "@/lib/enrich";
import { parseStatementCsv, StatementParseError } from "@/lib/parsers/csv";
import { RuleValidationError, validateRule } from "@/lib/rules";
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
    const txs = enrich(result.transactions, userRules());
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

export interface RuleState {
  ok: boolean;
  message: string;
}

export async function createRule(_prev: RuleState | null, form: FormData): Promise<RuleState> {
  try {
    const rule = validateRule({
      pattern: form.get("pattern"),
      matchType: form.get("matchType"),
      category: form.get("category"),
      direction: form.get("direction"),
    });
    addRule(rule);
    const changed = recategorizeAll();
    revalidatePath("/");
    revalidatePath("/rules");
    return {
      ok: true,
      message: `Rule added. ${changed} past transaction${changed === 1 ? "" : "s"} re-categorised.`,
    };
  } catch (err) {
    if (err instanceof RuleValidationError) return { ok: false, message: err.message };
    console.error(err);
    return { ok: false, message: "Couldn't save the rule." };
  }
}

export async function removeRule(id: number): Promise<void> {
  if (!Number.isInteger(id)) throw new Error("Invalid rule id");
  deleteRule(id);
  recategorizeAll();
  revalidatePath("/");
  revalidatePath("/rules");
}
