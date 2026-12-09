import {
  acceptError, amountText, canMarkTransfer, canUnmarkTransfer, cashTone, isTransfer, limitReached, parseAmount, showTransfer,
} from "@/lib/utils/cash";

describe("office cash helpers", () => {
  it("parses amounts with a comma and rounds to two places", () => {
    expect(parseAmount("12,5")).toBe(12.5);
    expect(parseAmount(" 3.456 ")).toBe(3.46);
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(amountText(120)).toBe("120");
    expect(amountText(10.5)).toBe("10.5");
  });

  it("validates the accepted sum against the cash on hand", () => {
    expect(acceptError("100", 100)).toBeNull();
    expect(acceptError("100,01", 100)).toBe("tooMuch");
    expect(acceptError("0", 100)).toBe("invalid");
    expect(acceptError("-5", 100)).toBe("invalid");
    expect(acceptError("x", 100)).toBe("invalid");
  });

  it("flags the limit and picks the tone", () => {
    expect(limitReached(500, 500)).toBe(true);
    expect(limitReached(499, 500)).toBe(false);
    expect(limitReached(10_000, null)).toBe(false);
    expect(cashTone(500, 500)).toBe("danger");
    expect(cashTone(50, 500)).toBe("saffron");
    expect(cashTone(0, 500)).toBe("neutral");
    expect(cashTone(null)).toBe("neutral");
  });

  it("decides what to show for an order", () => {
    expect(isTransfer({ paymentMethod: "TRANSFER" })).toBe(true);
    expect(isTransfer({ paymentMethod: "COD", transferStatus: "REJECTED" })).toBe(true);
    expect(isTransfer({ paymentMethod: "COD" })).toBe(false);
    expect(showTransfer(false, {})).toBe(false);
    expect(showTransfer(true, {})).toBe(true);
    expect(showTransfer(false, { transferStatus: "PENDING" })).toBe(true);
    expect(canMarkTransfer(true, {}, false)).toBe(true);
    expect(canMarkTransfer(false, {}, false)).toBe(false);
    expect(canMarkTransfer(true, { transferStatus: "PENDING" }, false)).toBe(false);
    expect(canMarkTransfer(true, {}, true)).toBe(false);
    expect(canUnmarkTransfer({ transferStatus: "CONFIRMED" }, false)).toBe(true);
    expect(canUnmarkTransfer({ transferStatus: "CONFIRMED" }, true)).toBe(false);
    expect(canUnmarkTransfer({}, false)).toBe(false);
  });
});
