import { hasCapability } from "@/lib/utils/capability";

describe("hasCapability", () => {
  it("allows routes without a requirement", () => {
    expect(hasCapability([], null)).toBe(true);
    expect(hasCapability(undefined, null)).toBe(true);
  });

  it("requires the capability to be granted", () => {
    expect(hasCapability(["dispatch", "couriers"], "dispatch")).toBe(true);
    expect(hasCapability(["dispatch"], "merchants")).toBe(false);
  });

  it("denies when the user is not loaded", () => {
    expect(hasCapability(null, "dispatch")).toBe(false);
    expect(hasCapability(undefined, "settings")).toBe(false);
  });
});
