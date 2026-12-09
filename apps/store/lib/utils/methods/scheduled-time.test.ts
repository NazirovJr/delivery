import { fmtScheduledAt } from "./scheduled-time";

const t = (key: string, options?: Record<string, unknown>) =>
  key.replace(/\{\{(\w+)\}\}/g, (_, name) => String(options?.[name]));

const now = new Date(2026, 11, 9, 12, 0).getTime();
const at = (day: number, h: number, m: number) => new Date(2026, 11, day, h, m).toISOString();

describe("fmtScheduledAt", () => {
  it("shows only the time for today", () => {
    expect(fmtScheduledAt(at(9, 19, 30), { t, now })).toBe("by 19:30");
  });

  it("marks tomorrow", () => {
    expect(fmtScheduledAt(at(10, 9, 5), { t, now })).toBe("tomorrow by 09:05");
  });

  it("uses a short date for later days", () => {
    expect(fmtScheduledAt(at(12, 19, 30), { t, lang: "ru", now })).toBe("12 дек by 19:30");
    expect(fmtScheduledAt(at(12, 19, 30), { t, lang: "en", now })).toBe("12 Dec by 19:30");
  });

  it("compares calendar days, not 24-hour spans", () => {
    const lateNow = new Date(2026, 11, 9, 23, 50).getTime();
    expect(fmtScheduledAt(at(10, 0, 20), { t, now: lateNow })).toBe("tomorrow by 00:20");
  });

  it("returns an empty string for missing or invalid values", () => {
    expect(fmtScheduledAt(null, { t, now })).toBe("");
    expect(fmtScheduledAt("nope", { t, now })).toBe("");
  });
});
