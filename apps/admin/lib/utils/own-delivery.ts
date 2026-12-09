// Fee field of a merchant with its own delivery: empty means the platform's price (null), garbage is undefined.
export function ownFeeValue(on: boolean, text: string): number | null | undefined {
  const v = text.trim().replace(",", ".");
  if (!on || !v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}
