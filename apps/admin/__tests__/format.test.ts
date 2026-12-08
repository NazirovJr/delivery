import { itemTotal } from "@/lib/utils/format";

describe("itemTotal", () => {
  it("uses the discounted price when present and adds option prices", () => {
    expect(
      itemTotal({
        quantity: 2,
        variation: { price: 20, discounted: 15 },
        addons: [{ options: [{ price: 2 }, { price: 3 }] }, { options: [{ price: 1 }] }],
      }),
    ).toBe((15 + 6) * 2);
  });

  it("falls back to price, quantity 1 and tolerates nulls", () => {
    expect(itemTotal({ variation: { price: 10, discounted: 0 } })).toBe(10);
    expect(itemTotal({ variation: null, addons: null })).toBe(0);
    expect(itemTotal({ variation: { price: 5 }, addons: [{ options: null }] })).toBe(5);
  });
});
