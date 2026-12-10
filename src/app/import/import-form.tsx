"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { importStatement, type ImportState } from "../actions";

const field =
  "mt-1 block w-full rounded-md border border-stone-300 bg-transparent px-3 py-2 text-sm dark:border-stone-700";

export function ImportForm() {
  const [state, action, pending] = useActionState<ImportState | null, FormData>(importStatement, null);
  const formRef = useRef<HTMLFormElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
    if (state?.needsPassword) passwordRef.current?.focus();
  }, [state]);

  return (
    <form
      ref={formRef}
      // Submit manually instead of via the `action` prop: React resets the form after
      // an action, which would clear the chosen file when we only need a password.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-4"
    >
      <label className="block">
        <span className="text-sm font-medium">Bank</span>
        <select name="bank" className={field} defaultValue="">
          <option value="">Detect automatically</option>
          <option value="hdfc">HDFC Bank</option>
          <option value="icici">ICICI Bank</option>
          <option value="sbi">State Bank of India</option>
          <option value="axis">Axis Bank</option>
        </select>
      </label>

      <label className="block">
        <span className="text-sm font-medium">Statement (CSV or PDF)</span>
        <input
          type="file"
          name="file"
          accept=".csv,text/csv,.pdf,application/pdf"
          className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-stone-200 file:px-3 file:py-2 dark:file:bg-stone-800"
        />
      </label>

      <label className="block">
        <span className="text-sm font-medium">PDF password</span>
        <span className="ml-2 text-xs text-stone-500">only if the statement is password-protected</span>
        <input
          ref={passwordRef}
          type="password"
          name="password"
          autoComplete="off"
          className={`${field} ${state?.needsPassword ? "border-amber-500 ring-1 ring-amber-500" : ""}`}
        />
        <span className="mt-1 block text-xs text-stone-500">
          Used only to open the file on your machine. It is never saved.
        </span>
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
              : state.needsPassword
                ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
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
