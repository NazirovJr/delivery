// Pure helpers of the «new order by phone» screen.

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
};

export type Issue = "phone" | "name" | "restaurant" | "cart" | "address" | "pin" | "recipientPhone";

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

// What is still missing before the order can be placed.
export const formIssues = (f: OrderForm): Issue[] => {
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
