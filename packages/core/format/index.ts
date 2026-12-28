import i18next from "i18next";

// One place for money, dates and times. The business runs in Tajikistan: times are shown in
// Asia/Dushanbe whatever the device zone is. The zone has been a fixed UTC+5 (no DST) since 2005, so a plain
// offset is exact and needs no Intl timezone support (Hermes, jest on any machine).
export const BUSINESS_TIME_ZONE = "Asia/Dushanbe";
const BUSINESS_OFFSET_MS = 5 * 3600_000;

export type Lang = "ru" | "tg" | "en";
export const normalizeLang = (raw?: string | null): Lang => {
  const code = String(raw ?? "").slice(0, 2).toLowerCase();
  return code === "tg" || code === "en" ? code : "ru";
};
const currentLang = () => normalizeLang(i18next.language);

const p2 = (n: number) => String(n).padStart(2, "0");

// ---------- money ----------

export const DEFAULT_CURRENCY = "сомонӣ";

// «1 250 сомонӣ», «1 250,50 сомонӣ»: thin space between thousands, no-break space before the currency,
// decimal comma, whole amounts without «,00».
export function formatMoney(amount: number | string | null | undefined, currency = DEFAULT_CURRENCY): string {
  const rounded = Math.round((Number(amount) || 0) * 100) / 100;
  const [int, frac] = rounded.toFixed(2).replace(/\.00$/, "").split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, "\u2009");
  return `${grouped}${frac ? "," + frac : ""}\u00a0${currency}`;
}

// Fixed digits with a point, for receipts and forms: «12.50».
export const formatAmount = (value: unknown, fractionDigits = 2) => {
  const amount = typeof value === "number" ? value : Number(value);
  return (Number.isFinite(amount) ? amount : 0).toFixed(fractionDigits);
};

// «1.2K», «3M»: counters on charts and cards.
export function formatCompact(num: number): string {
  const trim = (n: number) => n.toFixed(1).replace(/\.0$/, "");
  if (num >= 1e12) return `${trim(num / 1e12)}T`;
  if (num >= 1e9) return `${trim(num / 1e9)}B`;
  if (num >= 1e6) return `${trim(num / 1e6)}M`;
  if (num >= 1e3) return `${trim(num / 1e3)}K`;
  return num.toString();
}

// ---------- parsing ----------

// Accepts what the backend and old clients send: ISO string, epoch seconds or milliseconds (number or
// numeric string), Date, or a serialized `{ $date | date | value }`.
export const parseTimestamp = (value: unknown): Date | null => {
  let candidate = value;
  if (candidate && typeof candidate === "object" && !(candidate instanceof Date)) {
    const serialized = candidate as Record<string, unknown>;
    candidate = serialized.$date ?? serialized.date ?? serialized.value;
  }
  if (typeof candidate === "string" && /^\d+$/.test(candidate.trim())) candidate = Number(candidate);
  if (typeof candidate === "number" && candidate < 1e12) candidate *= 1000;
  if (!(candidate instanceof Date) && typeof candidate !== "string" && typeof candidate !== "number") return null;
  const date = candidate instanceof Date ? candidate : new Date(candidate);
  return Number.isFinite(date.getTime()) ? date : null;
};

// Calendar fields of an instant in Dushanbe.
const parts = (input: unknown) => {
  const date = parseTimestamp(input);
  if (!date) return null;
  const d = new Date(date.getTime() + BUSINESS_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
};

// ---------- dates and times ----------

// «07.12.2026»
export const fmtDate = (input: unknown): string => {
  const p = parts(input);
  return p ? `${p2(p.day)}.${p2(p.month + 1)}.${p.year}` : "";
};

// «07.12» for chart axes.
export const fmtDayMonth = (input: unknown): string => {
  const p = parts(input);
  return p ? `${p2(p.day)}.${p2(p.month + 1)}` : "";
};

// «14:05», always 24-hour.
export const fmtTime = (input: unknown): string => {
  const p = parts(input);
  return p ? `${p2(p.hour)}:${p2(p.minute)}` : "";
};

// «07.12.2026 14:05»
export const fmtDateTime = (input: unknown): string => (parts(input) ? `${fmtDate(input)} ${fmtTime(input)}` : "");

const MONTHS: Record<Lang, string[]> = {
  ru: ["янв.", "февр.", "мар.", "апр.", "мая", "июн.", "июл.", "авг.", "сент.", "окт.", "нояб.", "дек."],
  tg: ["янв.", "фев.", "мар.", "апр.", "май", "июн", "июл", "авг.", "сент.", "окт.", "нояб.", "дек."],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

// «7 дек. 2026, 14:05» (month name in the app language); `withYear: false` drops the year.
export const fmtDateTimeLong = (input: unknown, { lang, withYear = true }: { lang?: string; withYear?: boolean } = {}): string => {
  const p = parts(input);
  if (!p) return "";
  const month = MONTHS[lang ? normalizeLang(lang) : currentLang()][p.month];
  return `${p.day} ${month}${withYear ? ` ${p.year}` : ""}, ${fmtTime(input)}`;
};

const TODAY: Record<Lang, string> = { ru: "Сегодня", tg: "Имрӯз", en: "Today" };

const dayNumber = (input: unknown) => {
  const date = parseTimestamp(input);
  return date ? Math.floor((date.getTime() + BUSINESS_OFFSET_MS) / 86_400_000) : NaN;
};

export const isToday = (input: unknown, now: number = Date.now()) => dayNumber(input) === dayNumber(now);

// «Сегодня, 14:05» for today, «07.12.2026 14:05» otherwise.
export const fmtWhen = (input: unknown, { lang, now }: { lang?: string; now?: number } = {}): string => {
  if (!parts(input)) return "";
  return isToday(input, now) ? `${TODAY[lang ? normalizeLang(lang) : currentLang()]}, ${fmtTime(input)}` : fmtDateTime(input);
};

// ---------- opening hours ----------

const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

// Day of week and minutes since midnight in Dushanbe: opening hours are local to the merchant.
export const businessClock = (now: number = Date.now()): { day: Weekday; yesterday: Weekday; minutes: number } => {
  const d = new Date(now + BUSINESS_OFFSET_MS);
  const weekday = d.getUTCDay();
  return { day: WEEKDAYS[weekday], yesterday: WEEKDAYS[(weekday + 6) % 7], minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
};

type OpeningTimes = { day?: string | null; times?: ({ startTime?: (string | number)[] | null; endTime?: (string | number)[] | null } | null)[] | null }[];

const windows = (openingTimes: OpeningTimes | null | undefined, day: Weekday): [number, number][] =>
  (openingTimes ?? [])
    .filter((entry) => entry?.day === day)
    .flatMap((entry) => entry.times ?? [])
    .map((t) => [Number(t?.startTime?.[0]) * 60 + Number(t?.startTime?.[1]), Number(t?.endTime?.[0]) * 60 + Number(t?.endTime?.[1])] as [number, number])
    .filter(([start, end]) => Number.isFinite(start) && Number.isFinite(end));

// Same rule as the server's `is_open`: an end before the start runs past midnight into the next day.
export const isOpenAt = (openingTimes: OpeningTimes | null | undefined, now: number = Date.now()): boolean => {
  const { day, yesterday, minutes } = businessClock(now);
  if (windows(openingTimes, day).some(([start, end]) => (start <= end ? start <= minutes && minutes <= end : minutes >= start))) return true;
  return windows(openingTimes, yesterday).some(([start, end]) => end < start && minutes <= end);
};

// The next moment the merchant opens, within a week; null without hours.
export const nextOpening = (openingTimes: OpeningTimes | null | undefined, now: number = Date.now()): number | null => {
  const midnight = Math.floor((now + BUSINESS_OFFSET_MS) / 86_400_000) * 86_400_000 - BUSINESS_OFFSET_MS;
  for (let i = 0; i <= 7; i++) {
    const start = midnight + i * 86_400_000;
    const opens = windows(openingTimes, businessClock(start).day)
      .map(([from]) => start + from * 60_000)
      .filter((at) => at > now);
    if (opens.length) return Math.min(...opens);
  }
  return null;
};

// ---------- relative time ----------

type Unit = "minute" | "hour" | "day" | "month" | "year";
const NOW: Record<Lang, string> = { ru: "Только что", tg: "Ҳозир", en: "Just now" };
const UNITS: Record<Lang, Record<Unit, [string, string, string]>> = {
  // [one, few, many] for ru; tg has no plural; en uses [one, other, other].
  ru: {
    minute: ["минуту", "минуты", "минут"],
    hour: ["час", "часа", "часов"],
    day: ["день", "дня", "дней"],
    month: ["месяц", "месяца", "месяцев"],
    year: ["год", "года", "лет"],
  },
  tg: {
    minute: ["дақиқа", "дақиқа", "дақиқа"],
    hour: ["соат", "соат", "соат"],
    day: ["рӯз", "рӯз", "рӯз"],
    month: ["моҳ", "моҳ", "моҳ"],
    year: ["сол", "сол", "сол"],
  },
  en: {
    minute: ["minute", "minutes", "minutes"],
    hour: ["hour", "hours", "hours"],
    day: ["day", "days", "days"],
    month: ["month", "months", "months"],
    year: ["year", "years", "years"],
  },
};

const ruForm = (n: number) => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 0;
  return mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 1 : 2;
};

// «5 минут назад», «5 дақиқа пеш», «5 minutes ago»; a future time counts as «just now».
export const fmtRelative = (input: unknown, { lang, now = Date.now() }: { lang?: string; now?: number } = {}): string => {
  const date = parseTimestamp(input);
  if (!date) return "";
  const l = lang ? normalizeLang(lang) : currentLang();
  const minutes = Math.floor((now - date.getTime()) / 60_000);
  if (minutes < 1) return NOW[l];
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const months = Math.floor(days / 30);
  const [n, unit]: [number, Unit] =
    minutes < 60 ? [minutes, "minute"] : hours < 24 ? [hours, "hour"] : days < 30 ? [days, "day"] : months < 12 ? [months, "month"] : [Math.floor(months / 12), "year"];
  const forms = UNITS[l][unit];
  const word = l === "ru" ? forms[ruForm(n)] : l === "en" ? forms[n === 1 ? 0 : 1] : forms[0];
  return l === "tg" ? `${n} ${word} пеш` : l === "en" ? `${n} ${word} ago` : `${n} ${word} назад`;
};

// ---------- calendar days (no time zone) ----------

// Earnings are grouped by a day key: YYYY-MM-DD from our backend, DD-MM-YYYY from upstream Enatega.
export const parseDayKey = (value: string): Date | null => {
  const nums = value.split("-").map(Number);
  if (nums.length !== 3 || nums.some((n) => !Number.isFinite(n))) return null;
  const [year, month, day] = nums[0] > 31 ? nums : [nums[2], nums[1], nums[0]];
  const date = new Date(year, month - 1, day);
  return Number.isFinite(date.getTime()) ? date : null;
};

// A calendar date picked on the device or parsed from a day key: «07.12.2026», or «07.12» without the year.
// Not shifted by a zone: the date is what the user sees, not an instant.
export const fmtCalendarDate = (date: Date, withYear = true): string => {
  const day = `${p2(date.getDate())}.${p2(date.getMonth() + 1)}`;
  return withYear ? `${day}.${date.getFullYear()}` : day;
};

export const fmtDayKey = (value: string, withYear = true): string => {
  const date = parseDayKey(value);
  return date ? fmtCalendarDate(date, withYear) : value;
};
