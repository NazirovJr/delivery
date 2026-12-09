import { fmtDateTimeLong, fmtTime, isToday, parseTimestamp } from "@dastras/core";

export const MERCHANT_SILENT_MS = 5 * 60 * 1000;

type MarkedOrder = {
  orderStatus?: string | null;
  createdAt?: unknown;
  readyAt?: unknown;
  arrivedAt?: unknown;
  noAnswerAt?: unknown;
  scheduledFor?: unknown;
  releasedAt?: unknown;
  ownDelivery?: boolean | null;
  kind?: string | null;
  isPickedUp?: boolean | null;
  restaurant?: { officeRun?: boolean | null } | null;
};

const CLOSED = ["DELIVERED", "CANCELLED", "CANCELLEDBYREST"];
export type MarkKey = "ready" | "arrived" | "noAnswer";

// «Buy and bring» and parcels: no dishes, nothing to cook.
export const isErrand = (order: { kind?: string | null }) => order.kind === "SHOPPING" || order.kind === "PARCEL";

// Marks and alerts of an order; null timestamps mean "not set".
export function orderMarks(order: MarkedOrder, now: number = Date.now()) {
  const closed = CLOSED.includes(order.orderStatus ?? "");
  const noAnswer = !closed && !!order.noAnswerAt;
  const created = parseTimestamp(order.createdAt)?.getTime();
  const officeRun = !!order.restaurant?.officeRun;
  const merchantSilent = order.orderStatus === "PENDING" && !officeRun && created != null && now - created > MERCHANT_SILENT_MS;
  const ownDelivery = !!order.ownDelivery;
  const errand = isErrand(order);
  const canMarkReady = officeRun && !errand && !ownDelivery && !order.readyAt && (order.orderStatus === "ACCEPTED" || order.orderStatus === "ASSIGNED");
  const scheduled = !closed && !!order.scheduledFor;
  // Accepted but not yet handed to couriers: it is not late, it waits for its time.
  const waiting = scheduled && order.orderStatus !== "PENDING" && !order.releasedAt;
  const marks = ([
    { key: "ready", at: order.readyAt },
    { key: "arrived", at: order.arrivedAt },
    { key: "noAnswer", at: order.noAnswerAt },
  ] as { key: MarkKey; at: unknown }[]).filter((m) => !!m.at);
  // The merchant's own courier delivers: no Dastras courier, the office only closes the order if the merchant forgot.
  const canAssign = !ownDelivery && !order.isPickedUp && (order.orderStatus === "ACCEPTED" || order.orderStatus === "ASSIGNED");
  const canMarkDelivered = ownDelivery && order.orderStatus === "PICKED";
  return { errand, noAnswer, merchantSilent, canMarkReady, marks, scheduled, waiting, ownDelivery, canAssign, canMarkDelivered };
}

// Orders with a "customer does not answer" mark go first; the rest keep their order.
export const noAnswerFirst = <T extends MarkedOrder>(orders: T[]): T[] => {
  const hot = orders.filter((o) => orderMarks(o).noAnswer);
  return hot.length ? [...hot, ...orders.filter((o) => !hot.includes(o))] : orders;
};

type Translate = (key: string, opts?: Record<string, string>) => string;

// «Сегодня», «Завтра», «12 дек.» for the day chips
export const scheduleDay = (at: unknown, t: Translate, now: number = Date.now()): string =>
  isToday(at, now) ? t("sched.dayToday") : isToday(at, now + 86_400_000) ? t("sched.dayTomorrow") : fmtDateTimeLong(at, { withYear: false }).split(",")[0];

// «к 19:30», «завтра к 19:30», «12 дек. к 19:30»
export const scheduleWhen = (at: unknown, t: Translate, now: number = Date.now()): string => {
  const time = fmtTime(at);
  if (isToday(at, now)) return t("sched.today", { time });
  if (isToday(at, now + 86_400_000)) return t("sched.tomorrow", { time });
  return t("sched.date", { date: fmtDateTimeLong(at, { withYear: false }).split(",")[0], time });
};
