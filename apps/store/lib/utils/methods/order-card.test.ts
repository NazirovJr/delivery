import { itemLineTotal, orderSubTotal } from "./order-sub-total";
import { paymentMethodLabel } from "./payment-method";
import { IOrder, Item } from "../interfaces/order.interface";

const item = (qty: number, price: number, opts: number[][]) =>
  ({
    quantity: qty,
    variation: { price },
    addons: opts.map((o) => ({ options: o.map((p) => ({ price: p })) })),
  }) as unknown as Item;

describe("itemLineTotal", () => {
  it("adds addon options to the unit price", () => {
    expect(itemLineTotal(item(1, 25, [[3]]))).toBe(28);
    expect(itemLineTotal(item(2, 25, [[3, 2], [1]]))).toBe(62);
  });
  it("tolerates missing addons", () => {
    expect(itemLineTotal({ quantity: 3, variation: { price: 10 } } as unknown as Item)).toBe(30);
  });
  it("matches orderSubTotal", () => {
    const items = [item(1, 25, [[3]]), item(2, 10, [])];
    expect(orderSubTotal({ items } as unknown as IOrder)).toBe(48);
  });
});

describe("paymentMethodLabel", () => {
  const t = (k: string) => `T:${k}`;
  it("translates known codes", () => {
    expect(paymentMethodLabel("COD", t)).toBe("T:Payment method: COD");
    expect(paymentMethodLabel("transfer", t)).toBe("T:Payment method: TRANSFER");
  });
  it("falls back to the raw code and a dash", () => {
    expect(paymentMethodLabel("CRYPTO", t)).toBe("CRYPTO");
    expect(paymentMethodLabel(undefined, t)).toBe("—");
  });
});
