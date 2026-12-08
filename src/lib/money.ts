/**
 * Parse an Indian-formatted amount string into integer paise.
 * Handles "1,23,456.78", "1234", "1,234.5 Cr", "(500.00)", "-", "" and "₹ 99".
 * Returns null for blank / placeholder cells.
 */
export function parseAmountToPaise(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? Math.round(raw * 100) : null;

  let s = raw.trim();
  if (s === "" || s === "-" || s === "--" || s.toUpperCase() === "NA") return null;

  let sign = 1;
  if (/^\(.*\)$/.test(s)) {
    sign = -1;
    s = s.slice(1, -1);
  }
  if (/\bDr\.?$/i.test(s)) sign = -1;
  s = s.replace(/\b(Cr|Dr)\.?$/i, "").replace(/[₹,\s]|INR|Rs\.?/gi, "");
  if (s.startsWith("-")) {
    sign = -sign;
    s = s.slice(1);
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;

  const [whole, frac = ""] = s.split(".");
  const paise = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  return sign * paise;
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function formatPaise(paise: number): string {
  return inr.format(paise / 100);
}
