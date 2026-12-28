export const CASH_WARN_SHARE = 0.8;

export type CashLimitState = "none" | "ok" | "warning" | "blocked";

// Share of the limit already held; null when there is no limit.
export const cashLimitShare = (held: number, limit: number | null | undefined): number | null => {
  if (limit == null || !(limit > 0)) return null;
  return Math.max(0, held) / limit;
};

export const cashLimitState = (held: number, limit: number | null | undefined): CashLimitState => {
  const share = cashLimitShare(held, limit);
  if (share === null) return "none";
  if (share >= 1) return "blocked";
  return share >= CASH_WARN_SHARE ? "warning" : "ok";
};

// While the limit blocks new orders the office can accept the cash at any moment; no push exists for it.
export const CASH_BLOCKED_POLL_MS = 15000;

export const cashPollInterval = (held: number | null | undefined, limit: number | null | undefined): number =>
  held != null && cashLimitState(held, limit) === "blocked" ? CASH_BLOCKED_POLL_MS : 0;

type TransferOrder = {
  orderStatus?: string | null;
  paymentStatus?: string | null;
  paymentMethod?: string | null;
  transferStatus?: string | null;
  orderAmount?: number | string | null;
  amountToCollect?: number | string | null;
  kind?: string | null;
  purchaseAmount?: number | string | null;
};

export type TransferPill = { label: string; tone: "blue" | "saffron" | "neutral" | "danger" };

const marked = (order: TransferOrder) => !!order.transferStatus;

// Buttons of the transfer flow for an order in the sheet.
export const transferActions = (order: TransferOrder, transferEnabled?: boolean | null) => ({
  canMark: !!transferEnabled && order.orderStatus === "PICKED" && !marked(order),
  canUnmark: order.orderStatus === "PICKED" && order.transferStatus === "PENDING",
});

// What the courier takes from the customer. A transfer to the company never covers the purchase:
// the courier paid for it with their own money.
export const amountToCollect = (order: TransferOrder): number => {
  if (order.transferStatus === "PENDING" || order.transferStatus === "CONFIRMED") {
    return Number(order.purchaseAmount) || 0;
  }
  if (order.paymentStatus === "PAID") return 0;
  const amount = Number(order.amountToCollect ?? order.orderAmount);
  return Number.isFinite(amount) ? amount : 0;
};

// Pill for the transfer check; keys are translation keys.
export const transferPill = (order: TransferOrder): TransferPill | null => {
  switch (order.transferStatus) {
    case "PENDING":
      return { label: "Paid by transfer, being checked", tone: "saffron" };
    case "CONFIRMED":
      return { label: "Transfer confirmed", tone: "blue" };
    case "REJECTED":
      return { label: "Transfer rejected", tone: "danger" };
    default:
      return null;
  }
};

// Hint under the pill: what to do with the money.
export const transferHint = (order: TransferOrder): string | null => {
  const covered = order.transferStatus === "PENDING" || order.transferStatus === "CONFIRMED";
  if (covered && order.kind === "SHOPPING") return "Delivery is paid: take cash for the purchase only";
  if (order.transferStatus === "PENDING") return "Do not take cash";
  if (order.transferStatus === "REJECTED") {
    return order.orderStatus === "DELIVERED"
      ? "The amount is recorded to you as cash"
      : "The office did not confirm the transfer, take cash";
  }
  return null;
};

// Payment line in the delivered list of the cash screen.
export const paymentLabel = (order: TransferOrder): string =>
  order.paymentMethod === "TRANSFER" || marked(order) ? "Paid by transfer" : "Paid in cash";
