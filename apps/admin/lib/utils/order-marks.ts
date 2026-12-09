import { parseTimestamp } from "@dastras/core";

export const MERCHANT_SILENT_MS = 5 * 60 * 1000;

type MarkedOrder = {
  orderStatus?: string | null;
  createdAt?: unknown;
  readyAt?: unknown;
  arrivedAt?: unknown;
  noAnswerAt?: unknown;
  restaurant?: { officeRun?: boolean | null } | null;
};

const CLOSED = ["DELIVERED", "CANCELLED", "CANCELLEDBYREST"];
export type MarkKey = "ready" | "arrived" | "noAnswer";

// Marks and alerts of an order; null timestamps mean "not set".
export function orderMarks(order: MarkedOrder, now: number = Date.now()) {
  const closed = CLOSED.includes(order.orderStatus ?? "");
  const noAnswer = !closed && !!order.noAnswerAt;
  const created = parseTimestamp(order.createdAt)?.getTime();
  const officeRun = !!order.restaurant?.officeRun;
  const merchantSilent = order.orderStatus === "PENDING" && !officeRun && created != null && now - created > MERCHANT_SILENT_MS;
  const canMarkReady = officeRun && !order.readyAt && (order.orderStatus === "ACCEPTED" || order.orderStatus === "ASSIGNED");
  const marks = ([
    { key: "ready", at: order.readyAt },
    { key: "arrived", at: order.arrivedAt },
    { key: "noAnswer", at: order.noAnswerAt },
  ] as { key: MarkKey; at: unknown }[]).filter((m) => !!m.at);
  return { noAnswer, merchantSilent, canMarkReady, marks };
}

// Orders with a "customer does not answer" mark go first; the rest keep their order.
export const noAnswerFirst = <T extends MarkedOrder>(orders: T[]): T[] => {
  const hot = orders.filter((o) => orderMarks(o).noAnswer);
  return hot.length ? [...hot, ...orders.filter((o) => !hot.includes(o))] : orders;
};
