import type { BankId } from "../types";

/**
 * Describes how to read one bank's CSV / XLS-exported-as-CSV statement.
 * Each column is matched by a list of header aliases (case/space-insensitive),
 * because banks quietly rename columns between netbanking versions.
 *
 * NOTE: these were written from commonly seen export formats. Verify them
 * against your own statements and add aliases / fixtures when they differ.
 */
export interface BankProfile {
  id: BankId;
  name: string;
  date: string[];
  description: string[];
  /** Separate debit + credit columns (most banks) */
  debit?: string[];
  credit?: string[];
  /** Or a single signed amount column + optional Dr/Cr indicator column */
  amount?: string[];
  drCr?: string[];
  balance?: string[];
  reference?: string[];
}

export const PROFILES: BankProfile[] = [
  {
    id: "hdfc",
    name: "HDFC Bank",
    date: ["date"],
    description: ["narration"],
    debit: ["withdrawal amt.", "withdrawal amt", "withdrawal amount"],
    credit: ["deposit amt.", "deposit amt", "deposit amount"],
    balance: ["closing balance"],
    reference: ["chq./ref.no.", "chq/ref no", "chq./ref.no"],
  },
  {
    id: "icici",
    name: "ICICI Bank",
    date: ["transaction date", "value date"],
    description: ["transaction remarks", "remarks"],
    debit: ["withdrawal amount (inr )", "withdrawal amount (inr)", "withdrawal amount"],
    credit: ["deposit amount (inr )", "deposit amount (inr)", "deposit amount"],
    balance: ["balance (inr )", "balance (inr)", "balance"],
    reference: ["cheque number"],
  },
  {
    id: "sbi",
    name: "State Bank of India",
    date: ["txn date", "transaction date"],
    description: ["description", "narration"],
    debit: ["debit"],
    credit: ["credit"],
    balance: ["balance"],
    reference: ["ref no./cheque no.", "ref no/cheque no", "ref no./cheque\nno."],
  },
  {
    id: "axis",
    name: "Axis Bank",
    date: ["tran date", "transaction date"],
    description: ["particulars"],
    debit: ["dr", "debit"],
    credit: ["cr", "credit"],
    balance: ["bal", "balance"],
    reference: ["chqno", "cheque no"],
  },
];

export function normaliseHeader(h: string): string {
  return h.toLowerCase().replace(/\s+/g, " ").trim();
}
