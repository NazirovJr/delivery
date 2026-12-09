import { belongsTo } from "@/lib/apollo/order-cache";
import { orderMarks } from "@/lib/utils/order-marks";
import { ownFeeValue } from "@/lib/utils/own-delivery";

describe("ownFeeValue", () => {
  it("empty or off means the platform's price", () => {
    expect(ownFeeValue(true, "  ")).toBeNull();
    expect(ownFeeValue(false, "15")).toBeNull();
  });

  it("parses a fee with a comma", () => {
    expect(ownFeeValue(true, "12,5")).toBe(12.5);
    expect(ownFeeValue(true, "0")).toBe(0);
  });

  it("rejects garbage and negatives", () => {
    expect(ownFeeValue(true, "abc")).toBeUndefined();
    expect(ownFeeValue(true, "-3")).toBeUndefined();
  });
});

describe("own delivery orders", () => {
  const accepted = { orderStatus: "ACCEPTED", isPickedUp: false };

  it("can be assigned a courier only when delivered by the platform", () => {
    expect(orderMarks(accepted).canAssign).toBe(true);
    expect(orderMarks({ ...accepted, ownDelivery: true }).canAssign).toBe(false);
    expect(orderMarks({ ...accepted, isPickedUp: true }).canAssign).toBe(false);
    expect(orderMarks({ orderStatus: "PENDING" }).canAssign).toBe(false);
  });

  it("can be marked delivered by the office only while picked", () => {
    expect(orderMarks({ orderStatus: "PICKED", ownDelivery: true }).canMarkDelivered).toBe(true);
    expect(orderMarks({ orderStatus: "PICKED" }).canMarkDelivered).toBe(false);
    expect(orderMarks({ orderStatus: "ACCEPTED", ownDelivery: true }).canMarkDelivered).toBe(false);
  });

  it("is not offered as ready for a courier", () => {
    const o = { orderStatus: "ACCEPTED", restaurant: { officeRun: true } };
    expect(orderMarks(o).canMarkReady).toBe(true);
    expect(orderMarks({ ...o, ownDelivery: true }).canMarkReady).toBe(false);
  });

  it("stays out of the unassigned queue", () => {
    const o = { orderStatus: "ACCEPTED", isPickedUp: false, rider: null } as Parameters<typeof belongsTo>[1];
    expect(belongsTo("unassigned", o)).toBe(true);
    expect(belongsTo("unassigned", { ...o, ownDelivery: true })).toBe(false);
    expect(belongsTo("active", { ...o, ownDelivery: true })).toBe(true);
  });
});
