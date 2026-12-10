import { IOrder, Item } from "../interfaces/order.interface";

// Unit price: variation plus every selected addon option, as the backend prices it.
export const itemUnitPrice = (item: Item) =>
  (item.variation?.price ?? 0) +
  (item.addons ?? []).reduce(
    (sum, addon) =>
      sum + (addon.options ?? []).reduce((s, o) => s + (o.price ?? 0), 0),
    0,
  );

export const itemLineTotal = (item: Item) =>
  itemUnitPrice(item) * (item.quantity ?? 1);

export const orderSubTotal = (order: IOrder) =>
  order.items.reduce((total, item) => total + itemLineTotal(item), 0);
