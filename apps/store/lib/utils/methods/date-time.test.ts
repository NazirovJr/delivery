import { formatDate, formatDayKey, formatTimestampTime, parseDayKey } from "./date-time";

describe("parseDayKey", () => {
  it("reads both YYYY-MM-DD and DD-MM-YYYY", () => {
    expect(parseDayKey("2026-12-07")).toEqual(new Date(2026, 11, 7));
    expect(parseDayKey("07-12-2026")).toEqual(new Date(2026, 11, 7));
  });

  it("rejects malformed keys", () => {
    expect(parseDayKey("2026-12")).toBeNull();
    expect(parseDayKey("week-49")).toBeNull();
  });
});

describe("formatDate", () => {
  it("prints day.month.year whatever the locale", () => {
    expect(formatDate(new Date(2026, 0, 5))).toBe("05.01.2026");
    expect(formatDate(new Date(2026, 0, 5), false)).toBe("05.01");
  });
});

describe("formatDayKey", () => {
  it("prints the day independent of the device locale", () => {
    expect(formatDayKey("2026-12-07")).toBe("07.12.2026");
    expect(formatDayKey("07-12-2026", false)).toBe("07.12");
    expect(formatDayKey("week-49")).toBe("week-49");
  });
});

describe("formatTimestampTime", () => {
  it("uses a 24-hour clock", () => {
    expect(formatTimestampTime(new Date(2026, 11, 7, 14, 5))).toBe("14:05");
    expect(formatTimestampTime("nonsense")).toBeNull();
  });
});
