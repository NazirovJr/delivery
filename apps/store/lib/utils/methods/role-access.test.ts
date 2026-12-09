import { canUse, isForbiddenMessage, parseRole } from "./role-access";

describe("role access", () => {
  it("lets the owner use everything", () => {
    expect(canUse("OWNER", "wallet")).toBe(true);
    expect(canUse("OWNER", "staff")).toBe(true);
  });

  it("hides money, menu editing, profile and staff from a cashier", () => {
    for (const f of ["wallet", "earnings", "bankDetails", "menuEdit", "profileEdit", "workSchedule", "staff"] as const) {
      expect(canUse("STAFF", f)).toBe(false);
    }
  });

  it("treats a missing role as the owner and recognises Forbidden", () => {
    expect(parseRole(undefined)).toBe("OWNER");
    expect(parseRole("STAFF")).toBe("STAFF");
    expect(isForbiddenMessage("Forbidden")).toBe(true);
    expect(isForbiddenMessage("Order not found")).toBe(false);
  });
});
