const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function expandYear(y: number): number {
  return y < 100 ? 2000 + y : y;
}

function valid(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null; // e.g. 31/02
  return `${y}-${pad(m)}-${pad(d)}`;
}

/**
 * Parse the date formats Indian bank statements use into ISO YYYY-MM-DD.
 * Indian statements are day-first, so "05/04/24" is 5 April 2024.
 *
 * Supported: 05/04/24, 05/04/2024, 05-04-2024, 05.04.2024,
 *            5 Apr 2024, 05-Apr-2024, 05-Apr-24, 2024-04-05.
 */
export function parseIndianDate(raw: string): string | null {
  const s = raw.trim();

  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);

  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) return valid(expandYear(+m[3]), +m[2], +m[1]);

  m = s.match(/^(\d{1,2})[\s-]([A-Za-z]{3,4})[\s-,]+(\d{2}|\d{4})$/);
  if (m) {
    const month = MONTHS[m[2].toLowerCase()];
    if (!month) return null;
    return valid(expandYear(+m[3]), month, +m[1]);
  }

  return null;
}
