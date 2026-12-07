export const parseTimestamp = (value: unknown): Date | null => {
  let candidate = value;

  if (
    candidate &&
    typeof candidate === "object" &&
    !(candidate instanceof Date)
  ) {
    const serialized = candidate as Record<string, unknown>;
    candidate = serialized.$date ?? serialized.date ?? serialized.value;
  }

  if (typeof candidate === "string" && /^\d+$/.test(candidate.trim())) {
    candidate = Number(candidate);
  }
  if (typeof candidate === "number" && candidate < 1e12) {
    candidate *= 1000;
  }
  if (
    !(candidate instanceof Date) &&
    typeof candidate !== "string" &&
    typeof candidate !== "number"
  ) {
    return null;
  }

  const date = candidate instanceof Date ? candidate : new Date(candidate);
  return Number.isFinite(date.getTime()) ? date : null;
};

export const formatTimestampTime = (value: unknown): string | null =>
  parseTimestamp(value)?.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }) ?? null;

// Earnings are grouped by a day key: YYYY-MM-DD from our backend, DD-MM-YYYY from upstream Enatega.
export const parseDayKey = (value: string): Date | null => {
  const parts = value.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [year, month, day] = parts[0] > 31 ? parts : [parts[2], parts[1], parts[0]];
  const date = new Date(year, month - 1, day);
  return Number.isFinite(date.getTime()) ? date : null;
};
