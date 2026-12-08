export type BankId = "hdfc" | "icici" | "sbi" | "axis";

/** A transaction as read from a statement, before categorisation and storage. */
export interface ParsedTransaction {
  /** ISO date, YYYY-MM-DD */
  date: string;
  /** Raw narration / description from the statement */
  description: string;
  /** Amount in paise. Negative = money out (debit), positive = money in (credit). */
  amountPaise: number;
  /** Closing balance in paise, if the statement has one */
  balancePaise: number | null;
  /** Cheque / reference number column, if present */
  reference: string | null;
  bank: BankId;
}

export interface UpiDetails {
  /** Payee / payer name as printed in the narration */
  name: string | null;
  /** UPI ID (VPA), e.g. swiggy@icici */
  vpa: string | null;
  /** 12-digit UPI reference number (RRN) */
  rrn: string | null;
  /** Free-text note the payer typed, if any */
  note: string | null;
}

export interface Transaction extends ParsedTransaction {
  /** Stable hash used for de-duplication across overlapping imports */
  hash: string;
  category: string;
  /** Cleaned counterparty name used for grouping (e.g. "SWIGGY") */
  counterparty: string;
  upi: UpiDetails | null;
}
