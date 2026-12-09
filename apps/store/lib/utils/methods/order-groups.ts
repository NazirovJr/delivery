import type { IOrder } from "../interfaces/order.interface";

type SchedulingFields = Pick<IOrder, "orderStatus" | "scheduledFor" | "releasedAt">;

// Accepted but not yet released to couriers: the kitchen should not start yet.
export const isWaitingForTime = (order: SchedulingFields) =>
  order.orderStatus === "ACCEPTED" && !!order.scheduledFor && !order.releasedAt;

// The merchant's own courier: handed over once ready, then marked delivered; null when neither button applies.
export const ownDeliveryStep = (
  order: Pick<IOrder, "ownDelivery" | "orderStatus" | "readyAt">,
): "handover" | "deliver" | null => {
  if (!order.ownDelivery) return null;
  if (order.orderStatus === "PICKED") return "deliver";
  return order.orderStatus === "ACCEPTED" && order.readyAt ? "handover" : null;
};

// Cash the merchant's courier collects from the customer.
export const cashToCollect = (order: Pick<IOrder, "orderAmount" | "paidAmount">) =>
  Math.max((order.orderAmount ?? 0) - (order.paidAmount ?? 0), 0);

// Urgent orders first in their original order, then those waiting for their time, soonest first.
export const sortProcessingOrders = <T extends SchedulingFields>(orders: T[]): T[] => {
  const urgent = orders.filter((order) => !isWaitingForTime(order));
  const waiting = orders
    .filter(isWaitingForTime)
    .sort((a, b) => new Date(a.scheduledFor!).getTime() - new Date(b.scheduledFor!).getTime());
  return [...urgent, ...waiting];
};
