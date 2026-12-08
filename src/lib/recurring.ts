import type { Transaction } from "./types";

export interface RecurringPayment {
  counterparty: string;
  category: string;
  /** Typical (median) amount in paise, positive */
  typicalAmountPaise: number;
  cadence: "weekly" | "monthly" | "quarterly" | "yearly";
  occurrences: number;
  lastDate: string;
  nextExpectedDate: string;
}

const CADENCES: { name: RecurringPayment["cadence"]; days: number; tolerance: number }[] = [
  { name: "weekly", days: 7, tolerance: 2 },
  { name: "monthly", days: 30, tolerance: 4 },
  { name: "quarterly", days: 91, tolerance: 8 },
  { name: "yearly", days: 365, tolerance: 15 },
];

const DAY_MS = 86_400_000;
const toDays = (iso: string) => Date.parse(iso + "T00:00:00Z") / DAY_MS;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

/**
 * Find debits that repeat on a regular schedule with a stable amount —
 * subscriptions, SIPs, rent, EMIs. Amounts may drift a little (price hikes,
 * GST rounding), so we allow ±10% around the median.
 */
export function detectRecurring(txs: Transaction[], minOccurrences = 3): RecurringPayment[] {
  const groups = new Map<string, Transaction[]>();
  for (const tx of txs) {
    if (tx.amountPaise >= 0 || tx.category === "Transfers" || tx.category === "ATM Withdrawal") continue;
    const list = groups.get(tx.counterparty) ?? [];
    list.push(tx);
    groups.set(tx.counterparty, list);
  }

  const found: RecurringPayment[] = [];
  for (const [counterparty, list] of groups) {
    if (list.length < minOccurrences) continue;

    const amounts = list.map((t) => -t.amountPaise);
    const typical = median(amounts);
    const stable = list.filter((t) => Math.abs(-t.amountPaise - typical) <= typical * 0.1);
    if (stable.length < minOccurrences) continue;

    const sorted = stable.map((t) => t.date).sort();
    const gaps = sorted.slice(1).map((d, i) => toDays(d) - toDays(sorted[i]));
    const gap = median(gaps);
    const cadence = CADENCES.find((c) => Math.abs(gap - c.days) <= c.tolerance);
    if (!cadence) continue;

    // Most gaps should agree with the cadence, not just the median.
    const consistent = gaps.filter((g) => Math.abs(g - cadence.days) <= cadence.tolerance * 2).length;
    if (consistent / gaps.length < 0.7) continue;

    const lastDate = sorted[sorted.length - 1];
    const next = new Date((toDays(lastDate) + cadence.days) * DAY_MS).toISOString().slice(0, 10);
    found.push({
      counterparty,
      category: stable[0].category,
      typicalAmountPaise: typical,
      cadence: cadence.name,
      occurrences: stable.length,
      lastDate,
      nextExpectedDate: next,
    });
  }

  return found.sort((a, b) => b.typicalAmountPaise - a.typicalAmountPaise);
}
