import { createHash } from "node:crypto";
import type { ParsedTransaction } from "./types";

/**
 * Overlapping statement downloads (e.g. Jan–Mar then Mar–May) contain the same
 * rows twice. We fingerprint each transaction so re-imports are idempotent.
 *
 * The tricky case: two genuinely different but identical-looking transactions
 * on the same day (two ₹20 chai payments to the same vendor). Within one
 * statement we disambiguate by occurrence index, so the 2nd identical row gets
 * a different hash than the 1st. Re-importing the same statement then produces
 * the same hashes again, and nothing is double-counted.
 */
export function fingerprint(tx: ParsedTransaction, occurrence: number): string {
  const normalisedDesc = tx.description.toUpperCase().replace(/\s+/g, " ").trim();
  const key = [tx.bank, tx.date, tx.amountPaise, normalisedDesc, tx.reference ?? "", occurrence].join("|");
  return createHash("sha256").update(key).digest("hex").slice(0, 32);
}

export function withFingerprints<T extends ParsedTransaction>(txs: T[]): (T & { hash: string })[] {
  const seen = new Map<string, number>();
  return txs.map((tx) => {
    const base = fingerprint(tx, 0);
    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);
    return { ...tx, hash: occurrence === 0 ? base : fingerprint(tx, occurrence) };
  });
}
