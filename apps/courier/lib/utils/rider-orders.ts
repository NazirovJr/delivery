// A failed poll must not wipe the list: fall back to the last successful response.
// Empty only if nothing was ever loaded.
export const resolveRiderOrders = <T,>(
  data: T[] | null | undefined,
  hasError: boolean,
  lastGood: T[] | null | undefined,
): T[] | undefined => (hasError ? (data ?? lastGood ?? undefined) : (data ?? undefined));
