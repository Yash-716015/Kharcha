import Link from "next/link";
import { allTransactions, availableMonths, listTransactions, monthSummary, spendByCategory } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { detectRecurring } from "@/lib/recurring";
import { CategorySelect } from "./category-select";

export const dynamic = "force-dynamic";

function monthLabel(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const months = availableMonths();
  if (months.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-stone-300 p-10 text-center dark:border-stone-700">
        <h1 className="text-xl font-semibold">No transactions yet</h1>
        <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
          Import a bank statement to see where your money goes.
        </p>
        <Link href="/import" className="mt-4 inline-block rounded-md bg-stone-900 px-4 py-2 text-sm text-white dark:bg-stone-100 dark:text-stone-900">
          Import a statement
        </Link>
      </div>
    );
  }

  const { month: requested } = await searchParams;
  const month = requested && months.includes(requested) ? requested : months[0];
  const summary = monthSummary(month);
  const categories = spendByCategory(month);
  const maxSpend = Math.max(...categories.map((c) => c.spentPaise), 1);
  const txs = listTransactions({ month });
  const recurring = detectRecurring(allTransactions());

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">{monthLabel(month)}</h1>
        <div className="flex flex-wrap gap-2">
          {months.slice(0, 12).map((m) => (
            <Link
              key={m}
              href={`/?month=${m}`}
              className={`rounded-full px-3 py-1 text-xs ${
                m === month ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900" : "bg-stone-200 dark:bg-stone-800"
              }`}
            >
              {m}
            </Link>
          ))}
        </div>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <Stat label="Money in" value={formatPaise(summary.inPaise)} />
        <Stat label="Money out" value={formatPaise(summary.outPaise)} />
        <Stat label="Net" value={formatPaise(summary.inPaise - summary.outPaise)} />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Spending by category</h2>
        <ul className="space-y-2">
          {categories.map((c) => (
            <li key={c.category} className="grid grid-cols-[10rem_1fr_7rem] items-center gap-3 text-sm">
              <span>{c.category}</span>
              <span className="h-2 rounded-full bg-stone-200 dark:bg-stone-800">
                <span
                  className="block h-2 rounded-full bg-teal-600"
                  style={{ width: `${(c.spentPaise / maxSpend) * 100}%` }}
                />
              </span>
              <span className="text-right tabular-nums">{formatPaise(c.spentPaise)}</span>
            </li>
          ))}
        </ul>
      </section>

      {recurring.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Recurring payments</h2>
          <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 text-sm dark:divide-stone-800 dark:border-stone-800">
            {recurring.map((r) => (
              <li key={r.counterparty} className="flex items-center justify-between px-4 py-2">
                <span>
                  <span className="font-medium">{r.counterparty}</span>{" "}
                  <span className="text-stone-500">· {r.cadence} · {r.occurrences}×</span>
                </span>
                <span className="tabular-nums">
                  {formatPaise(r.typicalAmountPaise)}{" "}
                  <span className="text-stone-500">next ~{r.nextExpectedDate}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">Transactions</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-stone-500">
              <tr>
                <th className="py-2 pr-4 font-medium">Date</th>
                <th className="py-2 pr-4 font-medium">Counterparty</th>
                <th className="py-2 pr-4 font-medium">Category</th>
                <th className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
              {txs.map((t) => (
                <tr key={t.hash}>
                  <td className="py-2 pr-4 tabular-nums whitespace-nowrap">{t.date}</td>
                  <td className="py-2 pr-4" title={t.description}>
                    {t.counterparty}
                    {t.upi?.vpa && <span className="ml-2 text-xs text-stone-500">{t.upi.vpa}</span>}
                  </td>
                  <td className="py-2 pr-4">
                    <CategorySelect hash={t.hash} value={t.category} />
                  </td>
                  <td className={`py-2 text-right tabular-nums ${t.amountPaise > 0 ? "text-emerald-600" : ""}`}>
                    {formatPaise(t.amountPaise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-stone-200 p-4 dark:border-stone-800">
      <div className="text-xs uppercase tracking-wide text-stone-500">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}
