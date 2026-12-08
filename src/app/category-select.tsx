"use client";

import { useTransition } from "react";
import { CATEGORIES } from "@/lib/categorize";
import { updateCategory } from "./actions";

export function CategorySelect({ hash, value }: { hash: string; value: string }) {
  const [pending, start] = useTransition();
  return (
    <select
      aria-label="Category"
      defaultValue={value}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.value;
        start(() => updateCategory(hash, next));
      }}
      className="rounded border border-transparent bg-transparent px-1 py-0.5 text-sm hover:border-stone-300 disabled:opacity-50 dark:hover:border-stone-700"
    >
      {CATEGORIES.map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
    </select>
  );
}
