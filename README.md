# Kharcha

**Local-first personal finance for Indian bank statements.**

Import the CSV statements you download from netbanking, and Kharcha will parse them, sort UPI payments into categories, ignore duplicates when statement dates overlap, and spot recurring payments such as subscriptions, SIPs and EMIs. Everything runs and is stored on your own machine. Nothing is sent anywhere.

## Why

Most expense trackers rely on reading your SMS or linking your bank account, or they're built for US banks. Indian statements are messy in their own ways:

- **Every bank formats its CSV differently.** Header rows are buried under account details, and HDFC adds `********` separator rows. Dates come as `05/04/24` from one bank and `5 Apr 2024` from another.
- **UPI descriptions pack everything into one string**, such as `UPI-SWIGGY-swiggy@icici-ICIC0DC0099-600112345678-Order payment`, and every bank uses a different layout.
- **Downloaded statement periods often overlap**, so importing them naively counts transactions twice.

## Features (v0.1)

- CSV import for **HDFC, ICICI, SBI and Axis**. The bank is detected automatically from the header row.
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
  parsers/csv.ts        header detection + row parsing
  upi.ts                UPI narration parser, counterparty normalisation
  categorize.ts         built-in category rules
  rules.ts              user rule validation + compilation
  dedupe.ts             transaction fingerprints
  recurring.ts          subscription / SIP / EMI detection
  db.ts                 SQLite schema + queries
src/app/                Next.js App Router UI (server components + server actions)
fixtures/               synthetic sample statements used by tests
```

## Roadmap

- [ ] **PDF statement import.** Many banks only email password-protected PDFs. Extract the tables with `pdfjs-dist` and handle the password.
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

## Contributing a bank format

1. Export a statement as CSV and **replace every name, account number and reference number with fake values**.
2. Add the file to `fixtures/`.
3. Add or extend a profile in `src/lib/parsers/profiles.ts`.
4. Add a test in `src/lib/__tests__/`.

## License

MIT
