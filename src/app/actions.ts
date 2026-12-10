"use server";

import { revalidatePath } from "next/cache";
import { CATEGORIES } from "@/lib/categorize";
import { addRule, deleteRule, recategorizeAll, saveImport, setCategory, userRules } from "@/lib/db";
import { enrich } from "@/lib/enrich";
import { parseStatementCsv, StatementParseError, type ParseResult } from "@/lib/parsers/csv";
import { parseStatementPdf, PdfPasswordError } from "@/lib/parsers/pdf";
import { RuleValidationError, validateRule } from "@/lib/rules";
import type { BankId } from "@/lib/types";

export interface ImportState {
  ok: boolean;
  message: string;
  /** Set when a PDF is locked, so the form can highlight the password field */
  needsPassword?: boolean;
  details?: { bank: string; parsed: number; inserted: number; duplicates: number; skipped: number };
}

const MAX_BYTES = 10 * 1024 * 1024;

export async function importStatement(_prev: ImportState | null, form: FormData): Promise<ImportState> {
  const file = form.get("file");
  const bank = (form.get("bank") as string) || undefined;

  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a statement file first." };
  if (file.size > MAX_BYTES) return { ok: false, message: "File is larger than 10 MB." };

  const isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
  const isCsv = /\.csv$/i.test(file.name);
  if (!isPdf && !isCsv) {
    return { ok: false, message: "Upload a CSV or PDF statement downloaded from your bank's netbanking." };
  }

  try {
    let result: ParseResult;
    if (isPdf) {
      // The password is only used to open the file. It is never stored or logged.
      const password = (form.get("password") as string | null) ?? undefined;
      result = await parseStatementPdf(new Uint8Array(await file.arrayBuffer()), {
        password,
        preferredBank: bank as BankId | undefined,
      });
    } else {
      result = parseStatementCsv(await file.text(), bank as BankId | undefined);
    }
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
    if (err instanceof PdfPasswordError) return { ok: false, message: err.message, needsPassword: true };
    if (err instanceof StatementParseError) return { ok: false, message: err.message };
    console.error("Import failed:", err instanceof Error ? err.message : err);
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
