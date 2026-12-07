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

// Always 24-hour «14:05»: the device locale may default to AM/PM.
export const formatTimestampTime = (value: unknown): string | null => {
  const date = parseTimestamp(value);
  if (!date) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

// Earnings are grouped by a day key: YYYY-MM-DD from our backend, DD-MM-YYYY from upstream Enatega.
export const parseDayKey = (value: string): Date | null => {
  const parts = value.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [year, month, day] = parts[0] > 31 ? parts : [parts[2], parts[1], parts[0]];
  const date = new Date(year, month - 1, day);
  return Number.isFinite(date.getTime()) ? date : null;
};

// «07.12.2026», or «07.12» for chart axes; independent of the device locale.
export const formatDate = (date: Date, withYear = true): string => {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${pad(date.getDate())}.${pad(date.getMonth() + 1)}`;
  return withYear ? `${day}.${date.getFullYear()}` : day;
};

export const formatDayKey = (value: string, withYear = true): string => {
  const date = parseDayKey(value);
  return date ? formatDate(date, withYear) : value;
};
