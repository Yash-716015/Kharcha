import type { ParsedTransaction, UpiDetails } from "./types";

export const CATEGORIES = [
  "Food & Dining",
  "Groceries",
  "Shopping",
  "Travel",
  "Fuel",
  "Bills & Utilities",
  "Subscriptions",
  "Rent",
  "Health",
  "Investments",
  "EMI & Loans",
  "Salary",
  "Refunds & Cashback",
  "ATM Withdrawal",
  "Transfers",
  "Other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export interface Rule {
  category: Category;
  /** Matched against narration, UPI name and VPA (case-insensitive) */
  pattern: RegExp;
  /** Only apply to money out / money in */
  direction?: "debit" | "credit";
}

/**
 * Built-in rules, checked in order. User rules (stored in the DB) run first,
 * so anything here can be overridden without code changes.
 */
export const DEFAULT_RULES: Rule[] = [
  { category: "Salary", pattern: /\bSALARY\b|\bSAL\b.*CREDIT|PAYROLL/i, direction: "credit" },
  { category: "Refunds & Cashback", pattern: /REFUND|REVERSAL|CASHBACK|\bREV\b/i, direction: "credit" },
  { category: "ATM Withdrawal", pattern: /\bATM\b|\bATW\b|CASH WDL|NWD/i, direction: "debit" },
  { category: "Food & Dining", pattern: /SWIGGY(?!\s*INSTAMART)|ZOMATO|DOMINOS|MCDONALD|STARBUCKS|KFC|EATSURE|BURGER KING/i },
  { category: "Groceries", pattern: /BLINKIT|ZEPTO|INSTAMART|BIGBASKET|DMART|JIOMART|GROFERS|DUNZO/i },
  { category: "Subscriptions", pattern: /NETFLIX|SPOTIFY|HOTSTAR|PRIME VIDEO|YOUTUBE|APPLE\.COM|GOOGLE PLAY|JIOCINEMA|SONYLIV|CHATGPT|OPENAI|ANTHROPIC/i },
  { category: "Shopping", pattern: /AMAZON|FLIPKART|MYNTRA|AJIO|NYKAA|MEESHO|TATACLIQ|CROMA/i },
  { category: "Travel", pattern: /UBER|OLA(CABS)?\b|RAPIDO|IRCTC|MAKEMYTRIP|GOIBIBO|INDIGO|AIR INDIA|REDBUS|METRO|CLEARTRIP/i },
  { category: "Fuel", pattern: /PETROL|FUEL|\bHPCL\b|\bBPCL\b|INDIAN OIL|\bIOCL\b|SHELL/i },
  { category: "Bills & Utilities", pattern: /ELECTRICITY|BESCOM|MSEDCL|TATA POWER|AIRTEL|JIO\b|VODAFONE|\bVI\b|BSNL|BROADBAND|ACT FIBERNET|\bGAS\b|WATER BILL|BBPS|RECHARGE/i },
  { category: "Health", pattern: /PHARM|APOLLO|1MG|NETMEDS|PRACTO|HOSPITAL|CLINIC|MEDPLUS/i },
  { category: "Investments", pattern: /ZERODHA|GROWW|UPSTOX|KUVERA|MUTUAL FUND|\bSIP\b|\bMF\b|\bPPF\b|\bNPS\b|INDMONEY/i, direction: "debit" },
  { category: "EMI & Loans", pattern: /\bEMI\b|LOAN|BAJAJ FIN|\bNACH\b.*(FIN|LOAN)/i, direction: "debit" },
  { category: "Rent", pattern: /\bRENT\b|NOBROKER|HOUSING\.COM/i, direction: "debit" },
];

function haystack(tx: ParsedTransaction, upi: UpiDetails | null): string {
  return [tx.description, upi?.name, upi?.vpa, upi?.note].filter(Boolean).join(" ");
}

export function categorize(
  tx: ParsedTransaction,
  upi: UpiDetails | null,
  userRules: Rule[] = [],
): Category {
  const text = haystack(tx, upi);
  const direction = tx.amountPaise < 0 ? "debit" : "credit";

  for (const rule of [...userRules, ...DEFAULT_RULES]) {
    if (rule.direction && rule.direction !== direction) continue;
    if (rule.pattern.test(text)) return rule.category;
  }

  // A UPI payment to a phone-number VPA is almost always a person, not a merchant.
  if (upi?.vpa && /^\d{10}@/.test(upi.vpa)) return "Transfers";
  if (/\b(NEFT|IMPS|RTGS)\b/i.test(tx.description)) return "Transfers";
  return "Other";
}
