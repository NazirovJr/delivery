import {
  businessClock,
  createBoundedQueue,
  fmtCalendarDate,
  fmtDate,
  fmtDateTime,
  fmtDateTimeLong,
  fmtDayKey,
  fmtRelative,
  fmtTime,
  fmtWhen,
  formatAmount,
  formatCompact,
  formatMoney,
  isOpenAt,
  isToday,
  nextOpening,
  parseTimestamp,
} from "@dastras/core";

// 2026-12-07 22:30 UTC is already 03:30 on the 8th in Dushanbe (UTC+5): the day must not follow the device zone.
const lateEvening = "2026-12-07T22:30:00Z";

describe("dates in Asia/Dushanbe", () => {
  it("shifts the instant to the business zone, not the device zone", () => {
    expect(fmtDate(lateEvening)).toBe("08.12.2026");
    expect(fmtTime(lateEvening)).toBe("03:30");
    expect(fmtDateTime(lateEvening)).toBe("08.12.2026 03:30");
    expect(fmtDateTime("2026-03-07T09:05:00Z")).toBe("07.03.2026 14:05");
  });

  it("accepts epoch seconds, milliseconds and numeric strings", () => {
    const ms = Date.parse("2026-03-07T09:05:00Z");
    expect(fmtDateTime(ms)).toBe("07.03.2026 14:05");
    expect(fmtDateTime(ms / 1000)).toBe("07.03.2026 14:05");
    expect(fmtDateTime(String(ms))).toBe("07.03.2026 14:05");
    expect(parseTimestamp({ $date: ms })?.getTime()).toBe(ms);
  });

  it("returns an empty string for missing or invalid input", () => {
    for (const bad of [null, undefined, "", "not a date", {}]) {
      expect(fmtDate(bad)).toBe("");
      expect(fmtTime(bad)).toBe("");
      expect(fmtDateTime(bad)).toBe("");
      expect(fmtWhen(bad)).toBe("");
      expect(fmtRelative(bad)).toBe("");
    }
  });

  it("fmtWhen says today by the Dushanbe calendar day", () => {
    const now = Date.parse("2026-12-08T10:00:00Z");
    expect(isToday(lateEvening, now)).toBe(true);
    expect(fmtWhen(lateEvening, { lang: "ru", now })).toBe("Сегодня, 03:30");
    expect(fmtWhen(lateEvening, { lang: "tg", now })).toBe("Имрӯз, 03:30");
    expect(fmtWhen("2026-12-01T10:00:00Z", { lang: "en", now })).toBe("01.12.2026 15:00");
  });

  it("writes the month in the app language", () => {
    expect(fmtDateTimeLong("2026-12-07T09:05:00Z", { lang: "ru" })).toBe("7 дек. 2026, 14:05");
    expect(fmtDateTimeLong("2026-12-07T09:05:00Z", { lang: "en", withYear: false })).toBe("7 Dec, 14:05");
  });

  it("keeps calendar dates and day keys free of any zone shift", () => {
    expect(fmtCalendarDate(new Date(2026, 11, 7))).toBe("07.12.2026");
    expect(fmtCalendarDate(new Date(2026, 11, 7), false)).toBe("07.12");
    expect(fmtDayKey("2026-12-07")).toBe("07.12.2026");
    expect(fmtDayKey("07-12-2026", false)).toBe("07.12");
    expect(fmtDayKey("garbage")).toBe("garbage");
  });
});

describe("opening hours in Asia/Dushanbe", () => {
  const at = (iso: string) => Date.parse(iso);
  const every = (startTime: string[], endTime: string[]) =>
    ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map((day) => ({ day, times: [{ startTime, endTime }] }));

  it("reads the day and minutes in Dushanbe, not on the device", () => {
    // Monday 2026-12-07 22:30 UTC is Tuesday 03:30 in Dushanbe.
    expect(businessClock(at(lateEvening))).toEqual({ day: "TUE", yesterday: "MON", minutes: 210 });
  });

  it("matches the server for day windows", () => {
    const hours = every(["11", "00"], ["23", "00"]);
    expect(isOpenAt(hours, at("2026-12-09T07:00:00Z"))).toBe(true); // 12:00
    expect(isOpenAt(hours, at("2026-12-09T19:16:00Z"))).toBe(false); // 00:16
    expect(isOpenAt(hours, at("2026-12-09T18:00:00Z"))).toBe(true); // 23:00, end is inclusive
  });

  it("keeps a window past midnight open into the next day", () => {
    const night = [{ day: "MON", times: [{ startTime: ["18", "00"], endTime: ["02", "00"] }] }];
    expect(isOpenAt(night, at("2026-12-07T15:00:00Z"))).toBe(true); // Mon 20:00
    expect(isOpenAt(night, at("2026-12-07T20:30:00Z"))).toBe(true); // Tue 01:30, Monday's window
    expect(isOpenAt(night, at("2026-12-07T21:30:00Z"))).toBe(false); // Tue 02:30
  });

  it("is closed without hours or with broken entries", () => {
    expect(isOpenAt([], at(lateEvening))).toBe(false);
    expect(isOpenAt(null, at(lateEvening))).toBe(false);
    expect(isOpenAt([{ day: "TUE", times: [{ startTime: null, endTime: ["23"] }] }], at(lateEvening))).toBe(false);
  });
});

describe("next opening", () => {
  const at = (iso: string) => Date.parse(iso);
  const day = (name: string, ...times: [string, string][]) => ({
    day: name,
    times: times.map(([start, end]) => ({ startTime: start.split(":"), endTime: end.split(":") })),
  });

  it("finds the next window today, tomorrow or later in the week", () => {
    const hours = [day("WED", ["09:00", "12:00"], ["14:00", "20:00"]), day("THU", ["09:00", "20:00"])]; // 2026-12-09 is a Wednesday
    expect(nextOpening(hours, at("2026-12-09T01:00:00Z"))).toBe(at("2026-12-09T04:00:00Z")); // 06:00 -> 09:00
    expect(nextOpening(hours, at("2026-12-09T08:00:00Z"))).toBe(at("2026-12-09T09:00:00Z")); // 13:00 -> 14:00
    expect(nextOpening(hours, at("2026-12-09T17:00:00Z"))).toBe(at("2026-12-10T04:00:00Z")); // 22:00 -> Thu 09:00
    expect(nextOpening(hours, at("2026-12-10T17:00:00Z"))).toBe(at("2026-12-16T04:00:00Z")); // Thu 22:00 -> next Wed
  });

  it("is null without hours", () => {
    expect(nextOpening([], at("2026-12-09T01:00:00Z"))).toBeNull();
    expect(nextOpening(null, at("2026-12-09T01:00:00Z"))).toBeNull();
  });
});

describe("relative time", () => {
  const now = Date.parse("2026-12-08T12:00:00Z");
  const ago = (ms: number) => now - ms;
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  it("is localized with Russian plural forms", () => {
    expect(fmtRelative(ago(10_000), { lang: "ru", now })).toBe("Только что");
    expect(fmtRelative(ago(MIN), { lang: "ru", now })).toBe("1 минуту назад");
    expect(fmtRelative(ago(2 * MIN), { lang: "ru", now })).toBe("2 минуты назад");
    expect(fmtRelative(ago(11 * MIN), { lang: "ru", now })).toBe("11 минут назад");
    expect(fmtRelative(ago(21 * HOUR), { lang: "ru", now })).toBe("21 час назад");
    expect(fmtRelative(ago(3 * DAY), { lang: "ru", now })).toBe("3 дня назад");
    expect(fmtRelative(ago(400 * DAY), { lang: "ru", now })).toBe("1 год назад");
  });

  it("speaks Tajik and English", () => {
    expect(fmtRelative(ago(5 * MIN), { lang: "tg", now })).toBe("5 дақиқа пеш");
    expect(fmtRelative(ago(HOUR), { lang: "en", now })).toBe("1 hour ago");
    expect(fmtRelative(ago(2 * DAY), { lang: "en", now })).toBe("2 days ago");
  });
});

describe("money", () => {
  it("keeps the visible format: thin groups, decimal comma, no «,00»", () => {
    expect(formatMoney(1250)).toBe("1\u2009250\u00a0сомонӣ");
    expect(formatMoney(1250.5, "сом")).toBe("1\u2009250,50\u00a0сом");
    expect(formatMoney(1234567)).toBe("1\u2009234\u2009567\u00a0сомонӣ");
    expect(formatMoney(null)).toBe("0\u00a0сомонӣ");
    expect(formatMoney(12.345)).toBe("12,35\u00a0сомонӣ");
  });

  it("formats receipt amounts and compact counters", () => {
    expect(formatAmount(12.5)).toBe("12.50");
    expect(formatAmount("x")).toBe("0.00");
    expect(formatCompact(950)).toBe("950");
    expect(formatCompact(1200)).toBe("1.2K");
    expect(formatCompact(3_000_000)).toBe("3M");
  });
});

describe("bounded queue", () => {
  it("keeps only the latest N points", () => {
    const q = createBoundedQueue<number>(3);
    [1, 2, 3, 4, 5].forEach((n) => q.push(n));
    expect(q.size()).toBe(3);
    const sent: number[] = [];
    return q.flush(async (n) => void sent.push(n)).then((count) => {
      expect(sent).toEqual([3, 4, 5]);
      expect(count).toBe(3);
      expect(q.size()).toBe(0);
    });
  });

  it("stops at the first failure and keeps the rest for the next reconnect", async () => {
    const q = createBoundedQueue<number>(10);
    [1, 2, 3].forEach((n) => q.push(n));
    let offline = true;
    const sent: number[] = [];
    const send = async (n: number) => {
      if (offline && n === 2) throw new Error("offline");
      sent.push(n);
    };
    expect(await q.flush(send)).toBe(1);
    expect(q.size()).toBe(2);
    offline = false;
    expect(await q.flush(send)).toBe(2);
    expect(sent).toEqual([1, 2, 3]);
  });

  it("shares one pass between concurrent flushes", async () => {
    const q = createBoundedQueue<number>(5);
    [1, 2].forEach((n) => q.push(n));
    const send = jest.fn(async () => {});
    await Promise.all([q.flush(send), q.flush(send)]);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
