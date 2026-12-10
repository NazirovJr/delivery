// The order shown on the detail screen. Once delivered or released it drops out of the active list;
// the screen then keeps the last known copy instead of going blank.
export function resolveDetailOrder<T extends { _id: string }>(
  previous: T | undefined,
  orders: readonly T[] | null | undefined,
  id: string | undefined,
): T | undefined {
  return orders?.find((o) => o._id === id) ?? previous;
}
