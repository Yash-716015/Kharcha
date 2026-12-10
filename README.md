# Kharcha

**Local-first personal finance for Indian bank statements.**

Import the CSV or PDF statements you download from netbanking or get by email, and Kharcha will parse them, sort UPI payments into categories, ignore duplicates when statement dates overlap, and spot recurring payments such as subscriptions, SIPs and EMIs. Everything runs and is stored on your own machine. Nothing is sent anywhere.

## Why

Most expense trackers rely on reading your SMS or linking your bank account, or they're built for US banks. Indian statements are messy in their own ways:

- **Every bank formats its CSV differently.** Header rows are buried under account details, and HDFC adds `********` separator rows. Dates come as `05/04/24` from one bank and `5 Apr 2024` from another.
- **UPI descriptions pack everything into one string**, such as `UPI-SWIGGY-swiggy@icici-ICIC0DC0099-600112345678-Order payment`, and every bank uses a different layout.
- **Downloaded statement periods often overlap**, so importing them naively counts transactions twice.

## Features (v0.1)

- CSV import for **HDFC, ICICI, SBI and Axis**. The bank is detected automatically from the header row.
- **PDF statement import, including password-protected PDFs.** Kharcha rebuilds the transaction table from where text sits on each page, rejoins narrations that wrap onto a second line, follows the table across pages and ignores the summary footer. The password is only used to open the file and is never stored.
- A **UPI description parser** that pulls out the payee name, UPI ID, 12-digit reference number and note from all the common layouts.
- **Rule-based categorisation** that knows Indian merchants (Swiggy, Zomato, Blinkit, Zepto, Zerodha, BESCOM and more). Payments to phone-number UPI IDs are tagged as transfers to people.
- **Idempotent imports.** Each transaction gets a fingerprint, so re-importing a statement never double-counts. Two genuinely identical payments on the same day still count separately.
- **Category rules you can edit in the app** (the Rules page). For example, file your landlord's UPI ID under Rent or the local kirana store under Groceries. Your rules run before the built-in ones, newer rules win over older ones, and you can match plain text or a regular expression, for money in, money out or both. Adding or deleting a rule re-categorises past transactions, but never ones whose category you changed by hand.
- **Recurring payment detection** for weekly, monthly, quarterly and yearly schedules, with tolerance for small price changes.
- A **monthly dashboard** showing money in and out, spending by category, recurring payments and a transactions table where you can change any category.
- Amounts are stored as **integer paise**, so there are no floating-point rounding errors.

## Getting started

```bash
npm install
npm run seed     # optional: load the synthetic sample statements in fixtures/
npm run dev      # http://localhost:3000
```

The database is a single SQLite file at `data/kharcha.db`. Set `KHARCHA_DB` to keep it somewhere else.

```bash
npm test          # vitest
npm run typecheck
npm run lint
```

## Project layout

```
src/lib/
  parsers/profiles.ts   per-bank column aliases
  parsers/csv.ts        header detection + row parsing (shared by CSV and PDF)
  parsers/pdf.ts        PDF text extraction -> table rows
  upi.ts                UPI narration parser, counterparty normalisation
  categorize.ts         built-in category rules
  rules.ts              user rule validation + compilation
  dedupe.ts             transaction fingerprints
  recurring.ts          subscription / SIP / EMI detection
  db.ts                 SQLite schema + queries
src/app/                Next.js App Router UI (server components + server actions)
fixtures/               synthetic sample statements used by tests
scripts/                seed data + PDF fixture generator
```

## Roadmap

- [x] **PDF statement import**, including password-protected PDFs.
- [ ] **PDF headers that wrap onto two lines** (e.g. "Withdrawal" / "Amt." stacked), which some banks use.
- [ ] **Scanned (image-only) PDFs** via OCR.
- [ ] **Credit card statements**, which use different columns and have "Cr" suffixes for refunds.
- [x] **User-defined category rules**, edited in the UI and stored in SQLite.
- [ ] **"Make a rule from this"**: create a rule straight from a transaction when you change its category.
- [ ] **Monthly budgets** per category, with progress bars and alerts when spending goes over.
- [ ] **Transfers between your own accounts**, matched across banks so they don't count as spending.
- [ ] **Charts**, such as a 12-month spending trend and a category breakdown.
- [ ] **Search and filters** by text, amount range, category and bank.
- [ ] **Export** to CSV and to a format that works for filing income tax returns.
- [ ] **Data from real statements**: test fixtures for each bank's actual export, with personal details removed.
- [ ] **More banks**: Kotak, Yes Bank, IDFC First, AU Small Finance Bank.

## How PDF import works

A PDF has no real table inside it, just pieces of text drawn at x/y positions. `src/lib/parsers/pdf.ts`:

1. extracts every text item and its position with `pdfjs-dist`,
2. groups items into visual lines by their y position,
3. finds the header line ("Date, Narration, …, Closing Balance") using the same bank profiles as the CSV parser,
4. uses the header's positions to set column boundaries, so right-aligned amounts land in the right column,
5. attaches lines with no date to the row above (wrapped narrations),
6. passes the rows to the same parser the CSV import uses.

Because steps 3–6 are shared, a bank supported for CSV works for PDF as long as its PDF uses the same column names. The test suite checks that the sample PDF produces exactly the same transactions as the sample CSV.

The sample PDFs in `fixtures/` are synthetic. Regenerate them with `npm run fixtures:pdf`. The locked one's password is `test1234`.

**Known limitations:** scanned statements (images with no text) can't be read, and headers split across two lines aren't detected yet. Real bank PDFs vary, so please add a fixture (with personal details replaced) if yours doesn't import correctly.

## Contributing a bank format

1. Export a statement and **replace every name, account number and reference number with fake values**. For PDFs, the easiest way is to copy the layout into `scripts/make-pdf-fixtures.ts`.
2. Add the file to `fixtures/`.
3. Add or extend a profile in `src/lib/parsers/profiles.ts`.
4. Add a test in `src/lib/__tests__/`.

## License

MIT
