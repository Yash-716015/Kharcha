"use client";

import { useTransition } from "react";
import { removeRule } from "../actions";

export function DeleteRuleButton({ id }: { id: number }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => removeRule(id))}
      className="text-xs text-red-700 hover:underline disabled:opacity-50 dark:text-red-400"
    >
      {pending ? "Deleting…" : "Delete"}
    </button>
  );
}
