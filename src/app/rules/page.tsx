import { countMatches, listRules } from "@/lib/db";
import { DeleteRuleButton } from "./delete-rule-button";
import { RuleForm } from "./rule-form";

export const dynamic = "force-dynamic";

export default function RulesPage() {
  const rules = listRules();

  return (
    <div className="space-y-8">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold">Category rules</h1>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
          Teach Kharcha how to categorise your own payees, for example your landlord&apos;s UPI ID as{" "}
          <em>Rent</em> or a local kirana store as <em>Groceries</em>. Your rules run before the built-in ones,
          and newer rules win over older ones. Adding or deleting a rule re-categorises past transactions, except
          ones whose category you changed by hand.
        </p>
      </div>

      <RuleForm />

      <section>
        <h2 className="mb-3 text-lg font-semibold">Your rules</h2>
        {rules.length === 0 ? (
          <p className="text-sm text-stone-500">No rules yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-stone-500">
                <tr>
                  <th className="py-2 pr-4 font-medium">When the description</th>
                  <th className="py-2 pr-4 font-medium">Applies to</th>
                  <th className="py-2 pr-4 font-medium">Category</th>
                  <th className="py-2 pr-4 text-right font-medium">Matches</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-4">
                      {r.matchType === "regex" ? "matches regex " : "contains "}
                      <code className="rounded bg-stone-200 px-1.5 py-0.5 dark:bg-stone-800">{r.pattern}</code>
                    </td>
                    <td className="py-2 pr-4">
                      {r.direction === "debit" ? "Money out" : r.direction === "credit" ? "Money in" : "Both"}
                    </td>
                    <td className="py-2 pr-4">{r.category}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{countMatches(r)}</td>
                    <td className="py-2 text-right">
                      <DeleteRuleButton id={r.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
