import { CATEGORIES, type Category, type Rule } from "./categorize";

export type MatchType = "contains" | "regex";
export type Direction = "debit" | "credit" | null;

/** A category rule as the user created it and as it's stored in SQLite. */
export interface StoredRule {
  id: number;
  pattern: string;
  matchType: MatchType;
  category: Category;
  direction: Direction;
  createdAt: string;
}

export type NewRule = Omit<StoredRule, "id" | "createdAt">;

export const MAX_PATTERN_LENGTH = 200;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Turn a stored rule into the RegExp-based rule the categoriser runs. */
export function compileRule(rule: Pick<StoredRule, "pattern" | "matchType" | "category" | "direction">): Rule {
  const source = rule.matchType === "regex" ? rule.pattern : escapeRegex(rule.pattern.trim());
  return {
    category: rule.category,
    pattern: new RegExp(source, "i"),
    direction: rule.direction ?? undefined,
  };
}

export class RuleValidationError extends Error {}

/** Validate untrusted form input and return a clean NewRule, or throw a user-facing error. */
export function validateRule(input: {
  pattern: unknown;
  matchType: unknown;
  category: unknown;
  direction: unknown;
}): NewRule {
  const pattern = typeof input.pattern === "string" ? input.pattern.trim() : "";
  if (!pattern) throw new RuleValidationError("Enter some text to match.");
  if (pattern.length > MAX_PATTERN_LENGTH) {
    throw new RuleValidationError(`Keep the pattern under ${MAX_PATTERN_LENGTH} characters.`);
  }

  const matchType: MatchType = input.matchType === "regex" ? "regex" : "contains";
  if (matchType === "regex") {
    try {
      new RegExp(pattern, "i");
    } catch {
      throw new RuleValidationError("That isn't a valid regular expression.");
    }
  }

  if (typeof input.category !== "string" || !(CATEGORIES as readonly string[]).includes(input.category)) {
    throw new RuleValidationError("Pick a category.");
  }

  const direction: Direction =
    input.direction === "debit" || input.direction === "credit" ? input.direction : null;

  return { pattern, matchType, category: input.category as Category, direction };
}
