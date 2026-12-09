type Translate = (key: string, options?: Record<string, unknown>) => string;

const MONTHS: Record<string, string[]> = {
  ru: ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"],
  tg: ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

const pad = (n: number) => String(n).padStart(2, "0");
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

// «к 19:30» / «завтра к 19:30» / «12 дек к 19:30» in the device's local time.
export const fmtScheduledAt = (
  value: unknown,
  { t, lang = "ru", now = Date.now() }: { t: Translate; lang?: string; now?: number },
): string => {
  const date = typeof value === "string" ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const days = Math.round((dayStart(date) - dayStart(new Date(now))) / 86_400_000);
  if (days === 0) return t("by {{time}}", { time });
  if (days === 1) return t("tomorrow by {{time}}", { time });
  const months = MONTHS[lang] ?? MONTHS.en;
  return t("{{date}} by {{time}}", { date: `${date.getDate()} ${months[date.getMonth()]}`, time });
};
