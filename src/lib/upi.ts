import type { UpiDetails } from "./types";

const VPA_RE = /^[a-z0-9._-]{2,}@[a-z][a-z0-9]{1,}$/i;
const RRN_RE = /^\d{12}$/;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;

/**
 * Pull structured details out of a UPI narration.
 *
 * Banks print UPI transactions in a few different shapes, e.g.
 *   HDFC:  UPI-SWIGGY-swiggy@icici-ICIC0DC0099-412345678901-Order payment
 *   SBI:   TO TRANSFER-UPI/DR/412345678901/ZOMATO/YESB/zomato@ybl/Paym
 *   ICICI: UPI/412345678901/Payment from Ph/rahul@okaxis/HDFC Bank
 *   Axis:  UPI/P2M/412345678901/AMAZON PAY/Paid via/YES BANK
 *
 * Rather than one regex per bank, we split on the separators and classify each
 * token (RRN, VPA, IFSC, bank name, name, note). Returns null if this isn't UPI.
 */
export function parseUpi(description: string): UpiDetails | null {
  const text = description.replace(/\s+/g, " ").trim();
  if (!/\bUPI\b/i.test(text)) return null;

  const start = text.search(/\bUPI\b/i);
  const tokens = text
    .slice(start)
    .split(/[/-]/)
    .map((t) => t.trim())
    .filter(Boolean);

  const result: UpiDetails = { name: null, vpa: null, rrn: null, note: null };
  const words: string[] = [];

  for (const tok of tokens) {
    if (/^UPI$/i.test(tok)) continue;
    if (/^(DR|CR|P2M|P2A|TO TRANSFER|BY TRANSFER)$/i.test(tok)) continue;
    if (!result.rrn && RRN_RE.test(tok)) {
      result.rrn = tok;
      continue;
    }
    if (!result.vpa && VPA_RE.test(tok)) {
      result.vpa = tok.toLowerCase();
      continue;
    }
    if (IFSC_RE.test(tok)) continue;
    if (/^[A-Z]{4}$/.test(tok)) continue; // bank short code, e.g. YESB, HDFC
    if (/\bBANK\b/i.test(tok)) continue;
    words.push(tok);
  }

  // The first free-text token is the counterparty name; anything after it is the note.
  if (words.length > 0) result.name = words[0];
  if (words.length > 1) result.note = words.slice(1).join(" ");

  // Some banks put the name only in the VPA (e.g. 9876543210@ybl has no name though).
  if (!result.name && result.vpa) {
    const handle = result.vpa.split("@")[0];
    if (!/^\d+$/.test(handle)) result.name = handle;
  }

  return result;
}

/**
 * A short, stable label for grouping spend by merchant/person,
 * e.g. "UPI-SWIGGY LIMITED-..." -> "SWIGGY LIMITED".
 */
export function counterpartyFor(description: string, upi: UpiDetails | null): string {
  const base = upi?.name ?? description;
  return base
    .toUpperCase()
    .replace(/\b(ACH|ECS|NACH)\s+[DC]\b/g, " ")
    .replace(/\b(NEFT|IMPS|RTGS|POS|ACH|ECS|NACH)\b/g, " ")
    .replace(/[^A-Z0-9& ]+/g, " ")
    // Mandate / reference tokens change every month (NFX123, NFX124, 600112345678)
    .replace(/\b(?=[A-Z0-9]*\d{3})[A-Z0-9]+\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40) || "UNKNOWN";
}
