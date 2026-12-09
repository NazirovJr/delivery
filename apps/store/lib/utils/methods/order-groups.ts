import type { IOrder } from "../interfaces/order.interface";

type SchedulingFields = Pick<IOrder, "orderStatus" | "scheduledFor" | "releasedAt">;

// Accepted but not yet released to couriers: the kitchen should not start yet.
export const isWaitingForTime = (order: SchedulingFields) =>
  order.orderStatus === "ACCEPTED" && !!order.scheduledFor && !order.releasedAt;

// Urgent orders first in their original order, then those waiting for their time, soonest first.
export const sortProcessingOrders = <T extends SchedulingFields>(orders: T[]): T[] => {
  const urgent = orders.filter((order) => !isWaitingForTime(order));
  const waiting = orders
    .filter(isWaitingForTime)
    .sort((a, b) => new Date(a.scheduledFor!).getTime() - new Date(b.scheduledFor!).getTime());
  return [...urgent, ...waiting];
};
