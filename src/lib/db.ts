import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { categorize } from "./categorize";
import { compileRule, type NewRule, type StoredRule } from "./rules";
import type { Transaction } from "./types";

const DB_PATH = process.env.KHARCHA_DB ?? path.join(process.cwd(), "data", "kharcha.db");

let db: Database.Database | null = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS imports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  filename TEXT NOT NULL,
  bank TEXT NOT NULL,
  imported_at TEXT NOT NULL DEFAULT (datetime('now')),
  rows_total INTEGER NOT NULL,
  rows_inserted INTEGER NOT NULL,
  rows_skipped INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  hash TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  description TEXT NOT NULL,
  amount_paise INTEGER NOT NULL,
  balance_paise INTEGER,
  reference TEXT,
  bank TEXT NOT NULL,
  category TEXT NOT NULL,
  category_locked INTEGER NOT NULL DEFAULT 0,
  counterparty TEXT NOT NULL,
  upi_name TEXT,
  upi_vpa TEXT,
  upi_rrn TEXT,
  upi_note TEXT,
  import_id INTEGER REFERENCES imports(id)
);

CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_tx_category ON transactions(category);
CREATE INDEX IF NOT EXISTS idx_tx_counterparty ON transactions(counterparty);

CREATE TABLE IF NOT EXISTS rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pattern TEXT NOT NULL,
  match_type TEXT NOT NULL CHECK (match_type IN ('contains', 'regex')),
  category TEXT NOT NULL,
  direction TEXT CHECK (direction IN ('debit', 'credit')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

export function getDb(): Database.Database {
  if (db) return db;
  if (DB_PATH !== ":memory:") fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  return db;
}

interface Row {
  hash: string;
  date: string;
  description: string;
  amount_paise: number;
  balance_paise: number | null;
  reference: string | null;
  bank: Transaction["bank"];
  category: string;
  counterparty: string;
  upi_name: string | null;
  upi_vpa: string | null;
  upi_rrn: string | null;
  upi_note: string | null;
}

function fromRow(r: Row): Transaction {
  const hasUpi = r.upi_name || r.upi_vpa || r.upi_rrn;
  return {
    hash: r.hash,
    date: r.date,
    description: r.description,
    amountPaise: r.amount_paise,
    balancePaise: r.balance_paise,
    reference: r.reference,
    bank: r.bank,
    category: r.category,
    counterparty: r.counterparty,
    upi: hasUpi ? { name: r.upi_name, vpa: r.upi_vpa, rrn: r.upi_rrn, note: r.upi_note } : null,
  };
}

/** Insert transactions, ignoring ones we've already seen. Returns how many were new. */
export function saveImport(filename: string, bank: string, txs: Transaction[], skipped: number): number {
  const d = getDb();
  const insertImport = d.prepare(
    "INSERT INTO imports (filename, bank, rows_total, rows_inserted, rows_skipped) VALUES (?, ?, ?, 0, ?)",
  );
  const insertTx = d.prepare(`
    INSERT OR IGNORE INTO transactions
      (hash, date, description, amount_paise, balance_paise, reference, bank, category,
       counterparty, upi_name, upi_vpa, upi_rrn, upi_note, import_id)
    VALUES
      (@hash, @date, @description, @amountPaise, @balancePaise, @reference, @bank, @category,
       @counterparty, @upiName, @upiVpa, @upiRrn, @upiNote, @importId)
  `);
  const finish = d.prepare("UPDATE imports SET rows_inserted = ? WHERE id = ?");

  return d.transaction(() => {
    const importId = Number(insertImport.run(filename, bank, txs.length, skipped).lastInsertRowid);
    let inserted = 0;
    for (const tx of txs) {
      inserted += insertTx.run({
        ...tx,
        upiName: tx.upi?.name ?? null,
        upiVpa: tx.upi?.vpa ?? null,
        upiRrn: tx.upi?.rrn ?? null,
        upiNote: tx.upi?.note ?? null,
        importId,
      }).changes;
    }
    finish.run(inserted, importId);
    return inserted;
  })();
}

export function listTransactions(opts: { month?: string; limit?: number } = {}): Transaction[] {
  const rows = opts.month
    ? getDb()
        .prepare("SELECT * FROM transactions WHERE substr(date, 1, 7) = ? ORDER BY date DESC LIMIT ?")
        .all(opts.month, opts.limit ?? 500)
    : getDb().prepare("SELECT * FROM transactions ORDER BY date DESC LIMIT ?").all(opts.limit ?? 500);
  return (rows as Row[]).map(fromRow);
}

export function allTransactions(): Transaction[] {
  return (getDb().prepare("SELECT * FROM transactions ORDER BY date").all() as Row[]).map(fromRow);
}

export function availableMonths(): string[] {
  return (
    getDb().prepare("SELECT DISTINCT substr(date, 1, 7) AS m FROM transactions ORDER BY m DESC").all() as {
      m: string;
    }[]
  ).map((r) => r.m);
}

export interface CategoryTotal {
  category: string;
  spentPaise: number;
  count: number;
}

export function spendByCategory(month: string): CategoryTotal[] {
  return getDb()
    .prepare(
      `SELECT category, -SUM(amount_paise) AS spentPaise, COUNT(*) AS count
       FROM transactions
       WHERE amount_paise < 0 AND substr(date, 1, 7) = ?
       GROUP BY category ORDER BY spentPaise DESC`,
    )
    .all(month) as CategoryTotal[];
}

export function monthSummary(month: string): { inPaise: number; outPaise: number } {
  const r = getDb()
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN amount_paise > 0 THEN amount_paise END), 0) AS inPaise,
              COALESCE(-SUM(CASE WHEN amount_paise < 0 THEN amount_paise END), 0) AS outPaise
       FROM transactions WHERE substr(date, 1, 7) = ?`,
    )
    .get(month) as { inPaise: number; outPaise: number };
  return r;
}

export function setCategory(hash: string, category: string): void {
  getDb()
    .prepare("UPDATE transactions SET category = ?, category_locked = 1 WHERE hash = ?")
    .run(category, hash);
}

// ---------------------------------------------------------------------------
// User category rules
// ---------------------------------------------------------------------------

interface RuleRow {
  id: number;
  pattern: string;
  match_type: StoredRule["matchType"];
  category: StoredRule["category"];
  direction: StoredRule["direction"];
  created_at: string;
}

/** Newest first: a rule you add later wins over an older one that also matches. */
export function listRules(): StoredRule[] {
  return (getDb().prepare("SELECT * FROM rules ORDER BY id DESC").all() as RuleRow[]).map((r) => ({
    id: r.id,
    pattern: r.pattern,
    matchType: r.match_type,
    category: r.category,
    direction: r.direction,
    createdAt: r.created_at,
  }));
}

export function userRules() {
  return listRules().map(compileRule);
}

export function addRule(rule: NewRule): number {
  const res = getDb()
    .prepare("INSERT INTO rules (pattern, match_type, category, direction) VALUES (?, ?, ?, ?)")
    .run(rule.pattern, rule.matchType, rule.category, rule.direction);
  return Number(res.lastInsertRowid);
}

export function deleteRule(id: number): void {
  getDb().prepare("DELETE FROM rules WHERE id = ?").run(id);
}

/** How many stored transactions a rule would match (for the rules list). */
export function countMatches(rule: NewRule): number {
  const compiled = compileRule(rule);
  return allTransactions().filter((t) => {
    if (compiled.direction === "debit" && t.amountPaise >= 0) return false;
    if (compiled.direction === "credit" && t.amountPaise < 0) return false;
    const text = [t.description, t.upi?.name, t.upi?.vpa, t.upi?.note].filter(Boolean).join(" ");
    return compiled.pattern.test(text);
  }).length;
}

/**
 * Re-run categorisation over every stored transaction using the current rules.
 * Transactions whose category you changed by hand (category_locked = 1) are left alone.
 * Returns how many transactions changed category.
 */
export function recategorizeAll(): number {
  const d = getDb();
  const rules = userRules();
  const rows = d.prepare("SELECT * FROM transactions WHERE category_locked = 0").all() as Row[];
  const update = d.prepare("UPDATE transactions SET category = ? WHERE hash = ?");

  return d.transaction(() => {
    let changed = 0;
    for (const row of rows) {
      const tx = fromRow(row);
      const next = categorize(tx, tx.upi, rules);
      if (next !== tx.category) {
        update.run(next, tx.hash);
        changed++;
      }
    }
    return changed;
  })();
}
