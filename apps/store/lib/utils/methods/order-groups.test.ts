import { isWaitingForTime, sortProcessingOrders } from "./order-groups";

const order = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  orderStatus: "ACCEPTED",
  scheduledFor: null as string | null,
  releasedAt: null as string | null,
  ...extra,
});

describe("isWaitingForTime", () => {
  it("is true only for accepted scheduled orders that are not released", () => {
    expect(isWaitingForTime(order("a", { scheduledFor: "2026-12-10T15:00:00Z" }))).toBe(true);
    expect(
      isWaitingForTime(order("a", { scheduledFor: "2026-12-10T15:00:00Z", releasedAt: "2026-12-10T14:00:00Z" })),
    ).toBe(false);
    expect(isWaitingForTime(order("a"))).toBe(false);
    expect(isWaitingForTime(order("a", { orderStatus: "PICKED", scheduledFor: "2026-12-10T15:00:00Z" }))).toBe(false);
  });
});

describe("sortProcessingOrders", () => {
  it("puts waiting orders last, soonest first, keeping the rest in place", () => {
    const sorted = sortProcessingOrders([
      order("late", { scheduledFor: "2026-12-12T15:00:00Z" }),
      order("urgent-1"),
      order("soon", { scheduledFor: "2026-12-10T15:00:00Z" }),
      order("released", { scheduledFor: "2026-12-10T10:00:00Z", releasedAt: "2026-12-10T09:00:00Z" }),
    ]);
    expect(sorted.map((o) => o.id)).toEqual(["urgent-1", "released", "soon", "late"]);
  });

  it("does not mutate the input", () => {
    const input = [order("a", { scheduledFor: "2026-12-10T15:00:00Z" }), order("b")];
    sortProcessingOrders(input);
    expect(input.map((o) => o.id)).toEqual(["a", "b"]);
  });
});
