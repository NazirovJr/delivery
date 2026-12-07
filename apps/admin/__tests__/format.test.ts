import i18next from "i18next";

import { fmtDate, fmtDateTime, fmtTime, fmtWhen, itemTotal } from "@/lib/utils/format";

describe("date formatting", () => {
  const iso = new Date(2026, 2, 7, 14, 5).toISOString();

  it("formats date and time day-first, 24h", () => {
    expect(fmtDate(iso)).toBe("07.03.2026");
    expect(fmtTime(iso)).toBe("14:05");
    expect(fmtDateTime(iso)).toBe("07.03.2026 14:05");
  });

  it("returns an empty string for missing or invalid input", () => {
    for (const bad of [null, undefined, "", "not a date"]) {
      expect(fmtDate(bad)).toBe("");
      expect(fmtTime(bad)).toBe("");
      expect(fmtDateTime(bad)).toBe("");
      expect(fmtWhen(bad)).toBe("");
    }
  });

  it("fmtWhen says today for the current day and shows the date otherwise", () => {
    jest.spyOn(i18next, "t").mockImplementation(((k: string) => (k === "common.today" ? "Today" : k)) as never);
    const now = new Date();
    now.setHours(9, 3, 0, 0);
    expect(fmtWhen(now.toISOString())).toBe("Today, 09:03");
    expect(fmtWhen(iso)).toBe("07.03.2026 14:05");
    jest.restoreAllMocks();
  });
});

describe("itemTotal", () => {
  it("uses the discounted price when present and adds option prices", () => {
    expect(
      itemTotal({
        quantity: 2,
        variation: { price: 20, discounted: 15 },
        addons: [{ options: [{ price: 2 }, { price: 3 }] }, { options: [{ price: 1 }] }],
      }),
    ).toBe((15 + 6) * 2);
  });

  it("falls back to price, quantity 1 and tolerates nulls", () => {
    expect(itemTotal({ variation: { price: 10, discounted: 0 } })).toBe(10);
    expect(itemTotal({ variation: null, addons: null })).toBe(0);
    expect(itemTotal({ variation: { price: 5 }, addons: [{ options: null }] })).toBe(5);
  });
});
