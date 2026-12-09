import type { ErrandFields } from "@/lib/utils/interfaces/order.interface";

type ErrandOrder = Partial<ErrandFields> & { orderStatus?: string | null };

export const isErrand = (order: Pick<ErrandOrder, "kind">): boolean => !!order.kind && order.kind !== "FOOD";

// Translation key of the label shown instead of the restaurant name.
export const errandLabel = (order: Pick<ErrandOrder, "kind">): string | null =>
  order.kind === "SHOPPING" ? "Buy and bring" : order.kind === "PARCEL" ? "Parcel" : null;

export type PickupPoint = {
  address: string;
  location?: { latitude: number; longitude: number };
  anywhere: boolean;
};

type PickupOrder = ErrandOrder & {
  restaurant?: { address?: string | null; location?: { coordinates?: ArrayLike<number | string> | null } | null } | null;
};

const toPoint = (c?: ArrayLike<number | string> | null) => {
  const longitude = Number(c?.[0]);
  const latitude = Number(c?.[1]);
  return c && Number.isFinite(latitude) && Number.isFinite(longitude) && (latitude !== 0 || longitude !== 0)
    ? { latitude, longitude }
    : undefined;
};

// Where the courier goes first: the errand's own point, else (shopping) anywhere, else the restaurant.
export const getPickupPoint = (order: PickupOrder): PickupPoint => {
  if (!isErrand(order)) {
    return { address: order.restaurant?.address ?? "", location: toPoint(order.restaurant?.location?.coordinates), anywhere: false };
  }
  const location = toPoint(order.pickupLocation?.coordinates);
  const address = order.pickupAddress?.trim() ?? "";
  return { address, location, anywhere: !address && !location };
};

const num = (v: unknown): number | null => {
  const n = Number(v);
  return v != null && v !== "" && Number.isFinite(n) ? n : null;
};

// Shopping + delivery = total, shown to the courier once the receipt amount is entered.
export const purchaseBreakdown = (order: ErrandOrder & { orderAmount?: number | string | null }) => {
  const purchase = num(order.purchaseAmount);
  const delivery = num(order.orderAmount) ?? 0;
  if (!purchase) return null;
  return { purchase, delivery, total: purchase + delivery };
};

export type PurchaseCheck = { ok: true; amount: number } | { ok: false; error: "invalid" | "too_much" };

// Client-side check of the receipt amount; the server checks again.
export const validatePurchase = (input: string, max?: number | null): PurchaseCheck => {
  const amount = num(input.trim().replace(",", "."));
  if (amount === null || amount <= 0) return { ok: false, error: "invalid" };
  if (max != null && max > 0 && amount > max) return { ok: false, error: "too_much" };
  return { ok: true, amount: Math.round(amount * 100) / 100 };
};

// A shopping order cannot be delivered until the receipt amount is entered.
export const needsPurchase = (order: ErrandOrder): boolean => order.kind === "SHOPPING" && !num(order.purchaseAmount);

export const canSetPurchase = (order: ErrandOrder): boolean =>
  order.kind === "SHOPPING" && (order.orderStatus === "ASSIGNED" || order.orderStatus === "PICKED");

export const payerLabel = (payer?: string | null): string | null =>
  payer === "SENDER" ? "Sender pays" : payer === "RECIPIENT" ? "Recipient pays" : null;
