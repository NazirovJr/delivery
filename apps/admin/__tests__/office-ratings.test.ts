import {
  categoryKey, complaintVariables, ratingLabel, ratingVariables, roleKey, starsText,
} from "@/lib/utils/office-ratings";

describe("office ratings helpers", () => {
  it("maps the complaint filter to the server status", () => {
    expect(complaintVariables("open")).toEqual({ status: "open" });
    expect(complaintVariables("closed")).toEqual({ status: "closed" });
  });

  it("builds rating query variables", () => {
    expect(ratingVariables({ target: null, low: false })).toEqual({ target: undefined, maxStars: undefined });
    expect(ratingVariables({ target: "RIDER", low: true })).toEqual({ target: "RIDER", maxStars: 2 });
  });

  it("treats MERCHANT and RESTAURANT as the merchant", () => {
    expect(roleKey("MERCHANT")).toBe("restaurant");
    expect(roleKey("RESTAURANT")).toBe("restaurant");
    expect(roleKey("RIDER")).toBe("rider");
    expect(roleKey("PLATFORM")).toBe("platform");
    expect(roleKey(null)).toBeNull();
    expect(roleKey("X")).toBeNull();
  });

  it("falls back to OTHER for unknown categories", () => {
    expect(categoryKey("LATE")).toBe("LATE");
    expect(categoryKey("weird")).toBe("OTHER");
    expect(categoryKey(undefined)).toBe("OTHER");
  });

  it("draws stars within 0..5", () => {
    expect(starsText(3)).toBe("★★★☆☆");
    expect(starsText(9)).toBe("★★★★★");
    expect(starsText(-1)).toBe("☆☆☆☆☆");
  });

  it("formats a summary only when someone graded", () => {
    expect(ratingLabel({ average: 4.5, count: 12 })).toBe("★ 4.5 (12)");
    expect(ratingLabel({ average: null, count: 0 })).toBeNull();
    expect(ratingLabel(null)).toBeNull();
  });
});
