import { categorize, type Rule } from "./categorize";
import { withFingerprints } from "./dedupe";
import type { ParsedTransaction, Transaction } from "./types";
import { counterpartyFor, parseUpi } from "./upi";

/** Turn parsed statement rows into fully enriched transactions ready to store. */
export function enrich(parsed: ParsedTransaction[], userRules: Rule[] = []): Transaction[] {
  return withFingerprints(parsed).map((tx) => {
    const upi = parseUpi(tx.description);
    return {
      ...tx,
      upi,
      counterparty: counterpartyFor(tx.description, upi),
      category: categorize(tx, upi, userRules),
    };
  });
}
