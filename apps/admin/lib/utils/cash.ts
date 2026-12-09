export type TransferFilter = "PENDING" | "CONFIRMED" | "REJECTED";
export const TRANSFER_FILTERS: readonly TransferFilter[] = ["PENDING", "CONFIRMED", "REJECTED"];

export const parseAmount = (raw: string): number | null => {
  const n = Number(raw.trim().replace(",", "."));
  return Number.isFinite(n) && raw.trim() !== "" ? Math.round(n * 100) / 100 : null;
};

// The default sum is everything the courier holds.
export const amountText = (n: number): string => String(Math.round(n * 100) / 100);

export const acceptError = (raw: string, held: number): "invalid" | "tooMuch" | null => {
  const n = parseAmount(raw);
  if (n == null || n <= 0) return "invalid";
  return n > Math.round(held * 100) / 100 ? "tooMuch" : null;
};

export const limitReached = (held: number | null | undefined, limit: number | null | undefined): boolean =>
  limit != null && (held ?? 0) >= limit;

export const cashTone = (held: number | null | undefined, limit?: number | null): "danger" | "saffron" | "neutral" =>
  limitReached(held, limit) ? "danger" : (held ?? 0) > 0 ? "saffron" : "neutral";

type PayOrder = { paymentMethod?: string | null; transferStatus?: string | null };

export const isTransfer = (o: PayOrder): boolean => o.paymentMethod === "TRANSFER" || !!o.transferStatus;

// Transfer UI is shown while the feature is on, and for orders that already carry a mark.
export const showTransfer = (enabled: boolean | null | undefined, o: PayOrder): boolean => !!enabled || !!o.transferStatus;

export const canMarkTransfer = (enabled: boolean | null | undefined, o: PayOrder, closed: boolean): boolean =>
  !!enabled && !closed && !o.transferStatus;

export const canUnmarkTransfer = (o: PayOrder, closed: boolean): boolean => !closed && !!o.transferStatus;
