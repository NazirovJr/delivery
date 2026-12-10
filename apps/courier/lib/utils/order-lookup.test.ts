import { resolveDetailOrder } from "./order-lookup";

describe("resolveDetailOrder", () => {
  const a = { _id: "a", status: "PICKED" };
  const a2 = { _id: "a", status: "DELIVERED" };
  const b = { _id: "b", status: "ACCEPTED" };

  it("finds the order by id", () => {
    expect(resolveDetailOrder(undefined, [b, a], "a")).toBe(a);
  });

  it("prefers the fresh copy over the previous one", () => {
    expect(resolveDetailOrder(a, [a2], "a")).toBe(a2);
  });

  it("keeps the previous copy when the order left the list", () => {
    expect(resolveDetailOrder(a, [b], "a")).toBe(a);
    expect(resolveDetailOrder(a, undefined, "a")).toBe(a);
  });

  it("is undefined when the order was never seen", () => {
    expect(resolveDetailOrder(undefined, [b], "a")).toBeUndefined();
  });
});
