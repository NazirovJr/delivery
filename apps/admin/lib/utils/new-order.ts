// Pure helpers of the «new order by phone» screen.

import { isOpenAt } from "@dastras/core";

export type PickedOption = { _id: string; title: string; price: number };
export type PickedAddon = { _id: string; title: string; options: PickedOption[] };
export type AddonGroup = { _id: string; title: string; min: number; max: number };

export type CartLine = {
  key: string;
  foodId: string;
  foodTitle: string;
  variationId: string;
  variationTitle: string;
  price: number;
  quantity: number;
  note: string;
  addons: PickedAddon[];
};

export type Point = { latitude: number; longitude: number };

export type OrderForm = {
  phone: string;
  name: string;
  customerFound: boolean;
  restaurantId: string | null;
  cart: CartLine[];
  pickup: boolean;
  address: string;
  pin: Point | null;
  otherRecipient: boolean;
  recipientName: string;
  recipientPhone: string;
  scheduled?: boolean;
  slot?: number | null;
};

export type Issue = "phone" | "name" | "restaurant" | "cart" | "address" | "pin" | "recipientPhone" | "time" | "delivery";

// deliveryQuote of the server: the price and, for far areas, the fixed runs.
export type Quote = {
  available: boolean;
  fee?: number | null;
  baseFee?: number | null;
  freeFrom?: number | null;
  areaTitle?: string | null;
  runTimes: string[];
  nextRuns: string[];
  message?: string | null;
};

const PREFIX = "992";

// Digits of a phone typed the way people say it: «92 123 45 67», «+992 921234567», «0921234567».
// Returns «+992XXXXXXXXX» or null while it is not a full 9-digit local number.
export const normalizePhone = (raw: string): string | null => {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith(PREFIX) && d.length === 12) d = d.slice(3);
  else if (d.startsWith("0") && d.length === 10) d = d.slice(1);
  return d.length === 9 ? `+${PREFIX}${d}` : null;
};

export const PHONE_PREFIX = `+${PREFIX} `;

export const unitPrice = (l: Pick<CartLine, "price" | "addons">) =>
  l.price + l.addons.reduce((s, a) => s + a.options.reduce((x, o) => x + o.price, 0), 0);

export const lineTotal = (l: CartLine) => unitPrice(l) * l.quantity;

export const cartTotal = (cart: readonly CartLine[]) => cart.reduce((s, l) => s + lineTotal(l), 0);

// Groups of the add-ons that fail their min/max for the chosen options (a missing group counts as zero options).
export const addonProblems = (groups: readonly AddonGroup[], picked: readonly PickedAddon[]): string[] =>
  groups
    .filter((g) => {
      const n = picked.find((a) => a._id === g._id)?.options.length ?? 0;
      return n < g.min || n > Math.max(g.max, g.min);
    })
    .map((g) => g._id);

// Same variation, add-ons and note → the same cart line.
export const lineKey = (l: Pick<CartLine, "foodId" | "variationId" | "note" | "addons">) =>
  [l.foodId, l.variationId, l.note.trim(), ...l.addons.map((a) => `${a._id}:${a.options.map((o) => o._id).sort().join(",")}`).sort()].join("|");

// Adds a line, merging it with an identical one.
export const addToCart = (cart: readonly CartLine[], line: Omit<CartLine, "key">): CartLine[] => {
  const key = lineKey(line);
  const same = cart.find((l) => l.key === key);
  return same
    ? cart.map((l) => (l === same ? { ...l, quantity: Math.min(99, l.quantity + line.quantity) } : l))
    : [...cart, { ...line, key }];
};

// Sets the quantity of a line; zero removes it.
export const setQuantity = (cart: readonly CartLine[], key: string, quantity: number): CartLine[] =>
  cart.flatMap((l) => (l.key !== key ? [l] : quantity < 1 ? [] : [{ ...l, quantity: Math.min(99, quantity) }]));

// The `orderInput` the server expects: food / variation ids, add-ons with the chosen option ids.
export const buildOrderInput = (cart: readonly CartLine[]) =>
  cart.map((l) => ({
    food: l.foodId,
    variation: l.variationId,
    quantity: l.quantity,
    addons: l.addons.filter((a) => a.options.length).map((a) => ({ _id: a._id, options: a.options.map((o) => o._id) })),
    specialInstructions: l.note.trim() || undefined,
  }));

// Runs of the delivery area (epoch ms) when the order goes to a place that is served only by runs.
export const quoteRuns = (f: Pick<OrderForm, "pickup">, quote?: Quote | null): number[] =>
  !f.pickup && quote?.available && quote.runTimes.length ? quote.nextRuns.map((r) => Date.parse(r)).filter((t) => !Number.isNaN(t)) : [];

export const runsOnly = (f: Pick<OrderForm, "pickup">, quote?: Quote | null) => !f.pickup && !!quote?.available && quote.runTimes.length > 0;

// The chosen run, the first one by default.
export const chosenRun = (runs: readonly number[], slot?: number | null): number | null => (slot != null && runs.includes(slot) ? slot : runs[0] ?? null);

// The delivery time to send: the run for run-only areas, else the picked slot of a scheduled order.
export const scheduledAt = (f: Pick<OrderForm, "pickup" | "scheduled" | "slot">, quote?: Quote | null): number | null =>
  runsOnly(f, quote) ? chosenRun(quoteRuns(f, quote), f.slot) : f.scheduled && f.slot != null ? f.slot : null;

// Delivery price shown to the dispatcher; free when the platform pays all of it.
export const quoteFee = (f: Pick<OrderForm, "pickup">, quote?: Quote | null) => (f.pickup || !quote?.available ? 0 : quote.fee ?? 0);

export const quoteIsFree = (quote?: Quote | null) => !!quote?.available && quote.fee === 0 && (quote.baseFee ?? 0) > 0;

// Dishes plus delivery: what the customer pays in cash.
export const payable = (f: Pick<OrderForm, "pickup">, itemsTotal: number, quote?: Quote | null) => itemsTotal + quoteFee(f, quote);

// What is still missing before the order can be placed.
export const formIssues = (f: OrderForm, quote?: Quote | null): Issue[] => {
  const issues: Issue[] = [];
  if (!normalizePhone(f.phone)) issues.push("phone");
  if (!f.customerFound && !f.name.trim()) issues.push("name");
  if (!f.restaurantId) issues.push("restaurant");
  if (!f.cart.length) issues.push("cart");
  if (!f.pickup) {
    if (!f.address.trim()) issues.push("address");
    if (!f.pin) issues.push("pin");
  }
  if (f.otherRecipient && !normalizePhone(f.recipientPhone)) issues.push("recipientPhone");
  if (!f.pickup && quote && !quote.available) issues.push("delivery");
  if (runsOnly(f, quote) ? !quoteRuns(f, quote).length : f.scheduled && f.slot == null) issues.push("time");
  return issues;
};

// A key the server uses to drop a repeated request; [A-Za-z0-9_-], up to 64 chars.
export const newIdempotencyKey = () => `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;

// The address block of OfficeOrderInput. Pickup still needs a point: the merchant's.
export const buildAddress = (f: Pick<OrderForm, "pickup" | "address" | "pin">, details: string, merchantPin: Point) => {
  const p = f.pickup ? merchantPin : f.pin ?? merchantPin;
  return {
    deliveryAddress: f.pickup ? "" : f.address.trim(),
    details: f.pickup ? "" : details.trim(),
    latitude: p.latitude,
    longitude: p.longitude,
  };
};

const SLOT_STEP_MS = 15 * 60_000;
const DAY_MS = 86_400_000;
const BUSINESS_OFFSET_MS = 5 * 3600_000;
export const SCHEDULE_MIN_LEAD_MS = 45 * 60_000;
export const SCHEDULE_MAX_LEAD_MS = 7 * DAY_MS;

export type SlotDay = { start: number; slots: number[] };
// Times are a JSON scalar ["HH", "MM"] in the schema, hence unknown.
export type Hours = { day?: string | null; times?: { startTime?: unknown; endTime?: unknown }[] | null }[] | null;

// Delivery times (epoch ms) by business-day: every 15 minutes, from 45 minutes ahead up to 7 days, while the merchant
// is open. A merchant without hours in the data is not filtered: the server has the last word.
export const scheduleDays = (now: number, openingTimes?: Hours): SlotDay[] => {
  const hasHours = !!openingTimes?.some((o) => o?.times?.length);
  const first = Math.ceil((now + SCHEDULE_MIN_LEAD_MS) / SLOT_STEP_MS) * SLOT_STEP_MS;
  const today = Math.floor((now + BUSINESS_OFFSET_MS) / DAY_MS) * DAY_MS - BUSINESS_OFFSET_MS;
  return Array.from({ length: 7 }, (_, i) => today + i * DAY_MS)
    .map((start) => {
      const slots: number[] = [];
      for (let t = Math.max(start, first); t < start + DAY_MS && t <= now + SCHEDULE_MAX_LEAD_MS; t += SLOT_STEP_MS) {
        if (!hasHours || isOpenAt(openingTimes as Parameters<typeof isOpenAt>[0], t)) slots.push(t);
      }
      return { start, slots };
    })
    .filter((d) => d.slots.length);
};
