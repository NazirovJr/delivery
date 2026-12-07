import { parseDayKey } from "./date-time";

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
