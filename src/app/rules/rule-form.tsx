"use client";

import { useActionState, useEffect, useRef } from "react";
import { CATEGORIES } from "@/lib/categorize";
import { createRule, type RuleState } from "../actions";

const field =
  "mt-1 block w-full rounded-md border border-stone-300 bg-transparent px-3 py-2 text-sm dark:border-stone-700";

export function RuleForm() {
  const [state, action, pending] = useActionState<RuleState | null, FormData>(createRule, null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form
      ref={formRef}
      action={action}
      className="grid max-w-3xl gap-4 rounded-lg border border-stone-200 p-4 sm:grid-cols-2 dark:border-stone-800"
    >
      <label className="sm:col-span-2">
        <span className="text-sm font-medium">Description contains</span>
        <input
          name="pattern"
          required
          maxLength={200}
          placeholder="e.g. landlord@okhdfcbank or SHARMA GENERAL STORE"
          className={field}
        />
        <span className="mt-1 block text-xs text-stone-500">
          Checked against the full statement description, the UPI payee name, UPI ID and note. Not case-sensitive.
        </span>
      </label>

      <label>
        <span className="text-sm font-medium">Category</span>
        <select name="category" required defaultValue="" className={field}>
          <option value="" disabled>
            Choose…
          </option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>

      <label>
        <span className="text-sm font-medium">Applies to</span>
        <select name="direction" defaultValue="" className={field}>
          <option value="">Money in and out</option>
          <option value="debit">Money out only</option>
          <option value="credit">Money in only</option>
        </select>
      </label>

      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="matchType" value="regex" />
        Treat as a regular expression (advanced)
      </label>

      <div className="flex items-center gap-4 sm:col-span-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900"
        >
          {pending ? "Saving…" : "Add rule"}
        </button>
        {state && (
          <p role="status" className={`text-sm ${state.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}`}>
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
