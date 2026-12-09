import { resolveRiderOrders } from "./rider-orders";

describe("resolveRiderOrders", () => {
  const a = [{ id: 1 }];
  const b = [{ id: 2 }];

  it("uses fresh data", () => {
    expect(resolveRiderOrders(a, false, b)).toBe(a);
  });

  it("keeps the last good list when the request fails", () => {
    expect(resolveRiderOrders(undefined, true, b)).toBe(b);
  });

  it("prefers data kept by the cache on error", () => {
    expect(resolveRiderOrders(a, true, b)).toBe(a);
  });

  it("is empty only when nothing was ever loaded", () => {
    expect(resolveRiderOrders(undefined, true, null)).toBeUndefined();
    expect(resolveRiderOrders(undefined, false, b)).toBeUndefined();
  });

  it("a successful empty list still stops delivery", () => {
    expect(resolveRiderOrders([], false, b)).toEqual([]);
  });
});
