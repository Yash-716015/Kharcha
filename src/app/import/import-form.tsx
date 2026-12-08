"use client";

import { useActionState } from "react";
import { importStatement, type ImportState } from "../actions";

export function ImportForm() {
  const [state, action, pending] = useActionState<ImportState | null, FormData>(importStatement, null);

  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="text-sm font-medium">Bank</span>
        <select
          name="bank"
          className="mt-1 block w-full rounded-md border border-stone-300 bg-transparent px-3 py-2 text-sm dark:border-stone-700"
          defaultValue=""
        >
          <option value="">Detect automatically</option>
          <option value="hdfc">HDFC Bank</option>
          <option value="icici">ICICI Bank</option>
          <option value="sbi">State Bank of India</option>
          <option value="axis">Axis Bank</option>
        </select>
      </label>

      <label className="block">
        <span className="text-sm font-medium">Statement (CSV)</span>
        <input
          type="file"
          name="file"
          accept=".csv,text/csv"
          className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-stone-200 file:px-3 file:py-2 dark:file:bg-stone-800"
        />
      </label>

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900"
      >
        {pending ? "Importing…" : "Import"}
      </button>

      {state && (
        <div
          role="status"
          className={`rounded-md border p-3 text-sm ${
            state.ok
              ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
              : "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
          }`}
        >
          <p>{state.message}</p>
          {state.details && (
            <p className="mt-1 opacity-80">
              Detected {state.details.bank.toUpperCase()} · {state.details.parsed} rows read ·{" "}
              {state.details.duplicates} already imported · {state.details.skipped} rows skipped
            </p>
          )}
        </div>
      )}
    </form>
  );
}
