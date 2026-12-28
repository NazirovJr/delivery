// What the courier may offer the customer to confirm, and the variables of proposeOrderChange.

type ChangeOrder = {
  kind?: string | null;
  orderStatus?: string | null;
  transferStatus?: string | null;
};

export const canOfferChange = (order: ChangeOrder): boolean =>
  order.kind !== "PARCEL" &&
  (order.orderStatus === "ASSIGNED" || order.orderStatus === "PICKED") &&
  order.transferStatus !== "PENDING" &&
  order.transferStatus !== "CONFIRMED";

export type ChangeDraft = { lineId: string | null; text: string; sum: string };

export type ChangeRequest = { kind: string; text?: string; amount?: number; lineId?: string };

// With an item chosen and nothing typed it is "remove it"; without one the sum is an extra cost.
export const buildChange = ({ lineId, text, sum }: ChangeDraft): ChangeRequest | null => {
  const offered = text.trim();
  if (lineId && !offered && !sum.trim()) return { kind: "REMOVE", lineId };
  const amount = Number(sum.trim().replace(",", "."));
  if (offered.length < 2 || !Number.isFinite(amount) || amount <= 0) return null;
  return lineId ? { kind: "REPLACE", lineId, text: offered, amount } : { kind: "EXTRA_COST", text: offered, amount };
};
