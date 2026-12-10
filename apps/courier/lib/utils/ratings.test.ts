import {
  buildRatingComment,
  formatRatingSummary,
  isComplaintTextValid,
  ratableTargets,
  ratedBy,
  shouldAutoLeaveAfterDelivery,
} from "./ratings";

describe("ratableTargets", () => {
  it("keeps only targets the courier app can grade, in app order", () => {
    expect(ratableTargets(["RESTAURANT", "CUSTOMER"])).toEqual(["CUSTOMER", "RESTAURANT"]);
    expect(ratableTargets(["RIDER", "CUSTOMER"])).toEqual(["CUSTOMER"]);
  });

  it("is empty without data", () => {
    expect(ratableTargets(null)).toEqual([]);
    expect(ratableTargets(undefined)).toEqual([]);
    expect(ratableTargets([])).toEqual([]);
  });
});

describe("ratedBy", () => {
  const mine = [{ target: "CUSTOMER", stars: 4, comment: "ok" }];
  it("finds a grade by target", () => {
    expect(ratedBy(mine, "CUSTOMER")?.stars).toBe(4);
    expect(ratedBy(mine, "RESTAURANT")).toBeNull();
    expect(ratedBy(null, "CUSTOMER")).toBeNull();
  });
});

describe("formatRatingSummary", () => {
  it("formats average and count", () => {
    expect(formatRatingSummary({ average: 4.6, count: 12 })).toBe("★ 4.6 · 12");
    expect(formatRatingSummary({ average: 5, count: 1 })).toBe("★ 5.0 · 1");
  });

  it("hides an empty summary", () => {
    expect(formatRatingSummary({ average: null, count: 0 })).toBeNull();
    expect(formatRatingSummary({ average: 4, count: 0 })).toBeNull();
    expect(formatRatingSummary(null)).toBeNull();
  });
});

describe("isComplaintTextValid", () => {
  it("needs 10 to 2000 characters after trimming", () => {
    expect(isComplaintTextValid("short")).toBe(false);
    expect(isComplaintTextValid("   short    ")).toBe(false);
    expect(isComplaintTextValid("long enough text")).toBe(true);
    expect(isComplaintTextValid("x".repeat(2001))).toBe(false);
  });
});

describe("buildRatingComment", () => {
  it("returns null for an empty comment and trims otherwise", () => {
    expect(buildRatingComment("   ")).toBeNull();
    expect(buildRatingComment(" polite ")).toBe("polite");
  });
});

describe("shouldAutoLeaveAfterDelivery", () => {
  it("stays while the order can still be graded", () => {
    expect(shouldAutoLeaveAfterDelivery(["CUSTOMER"])).toBe(false);
  });

  it("leaves when there is nothing to grade", () => {
    expect(shouldAutoLeaveAfterDelivery([])).toBe(true);
    expect(shouldAutoLeaveAfterDelivery(null)).toBe(true);
    expect(shouldAutoLeaveAfterDelivery(["RIDER"])).toBe(true);
  });
});
