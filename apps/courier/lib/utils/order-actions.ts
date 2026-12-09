import type { IOrder } from "@/lib/utils/interfaces/order.interface";

export const RELEASE_REASONS = ["Vehicle broke down", "Too far", "Cannot make it in time", "Other"] as const;
export type ReleaseReason = (typeof RELEASE_REASONS)[number];

type ActionOrder = Pick<IOrder, "orderStatus" | "readyAt" | "arrivedAt" | "noAnswerAt">;

// Which extra courier actions the order screen offers right now.
export const getOrderActions = (order: ActionOrder) => {
  const assigned = order.orderStatus === "ASSIGNED";
  const picked = order.orderStatus === "PICKED";
  return {
    showReadyBanner: assigned && !!order.readyAt,
    canRelease: assigned,
    canMarkArrived: picked && !order.arrivedAt,
    canMarkNoAnswer: picked && !!order.arrivedAt && !order.noAnswerAt,
    noAnswerSent: picked && !!order.noAnswerAt,
  };
};

// The reason sent to the server: "Other" needs a typed text, the rest are fixed labels.
export const buildReleaseReason = (
  reason: ReleaseReason | null,
  otherText: string,
  translate: (key: string) => string = (key) => key,
): string | null => {
  if (!reason) return null;
  if (reason !== "Other") return translate(reason);
  return otherText.trim() || null;
};
