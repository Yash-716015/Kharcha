/**
 * Load the sample statements in fixtures/ into the local database,
 * so you can try the dashboard without using your real bank data.
 *   npm run seed
 */
import fs from "node:fs";
import path from "node:path";
import { saveImport, userRules } from "../src/lib/db";
import { enrich } from "../src/lib/enrich";
import { parseStatementCsv } from "../src/lib/parsers/csv";

const dir = path.join(process.cwd(), "fixtures");
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".csv"))) {
  const result = parseStatementCsv(fs.readFileSync(path.join(dir, file), "utf8"));
  const inserted = saveImport(file, result.bank, enrich(result.transactions, userRules()), result.skipped.length);
  console.log(`${file}: ${result.bank}, ${inserted} new / ${result.transactions.length} rows`);
}
