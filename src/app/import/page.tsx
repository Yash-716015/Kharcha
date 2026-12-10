import { ImportForm } from "./import-form";

export default function ImportPage() {
  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Import a statement</h1>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
          Upload the CSV or PDF statement you downloaded from netbanking (or got by email). Overlapping date ranges are
          fine — transactions you&apos;ve already imported are skipped. Everything stays on your machine.
        </p>
      </div>
      <ImportForm />
    </div>
  );
}
