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
