import {
  buildRatingComment,
  complaintTargets,
  formatRatingSummary,
  isComplaintTextValid,
  ratableTargets,
  ratedBy,
} from "./ratings";

describe("ratableTargets", () => {
  it("keeps only targets the courier app can grade, in app order", () => {
    expect(ratableTargets(["CUSTOMER", "RIDER"])).toEqual(["RIDER", "CUSTOMER"]);
    expect(ratableTargets(["RESTAURANT", "CUSTOMER"])).toEqual(["CUSTOMER"]);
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
    expect(ratedBy(mine, "RIDER")).toBeNull();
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

describe("complaintTargets", () => {
  it("offers the courier only when the order had one", () => {
    expect(complaintTargets(true)).toEqual(["RIDER", "CUSTOMER", "PLATFORM"]);
    expect(complaintTargets(false)).toEqual(["CUSTOMER", "PLATFORM"]);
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
