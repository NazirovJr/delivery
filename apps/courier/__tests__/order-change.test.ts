import { buildChange, canOfferChange } from "@/lib/utils/order-change";

describe("order change", () => {
  it("is offered only on an order the courier carries and the customer has not paid", () => {
    expect(canOfferChange({ kind: "FOOD", orderStatus: "PICKED" })).toBe(true);
    expect(canOfferChange({ kind: "SHOPPING", orderStatus: "ASSIGNED", transferStatus: "REJECTED" })).toBe(true);
    expect(canOfferChange({ kind: "PARCEL", orderStatus: "PICKED" })).toBe(false);
    expect(canOfferChange({ kind: "FOOD", orderStatus: "DELIVERED" })).toBe(false);
    expect(canOfferChange({ kind: "FOOD", orderStatus: "PICKED", transferStatus: "PENDING" })).toBe(false);
  });

  it("builds the request from the chosen item, the text and the sum", () => {
    expect(buildChange({ lineId: null, text: " Bag ", sum: "2,5" })).toEqual({ kind: "EXTRA_COST", text: "Bag", amount: 2.5 });
    expect(buildChange({ lineId: "7", text: "Fanta", sum: "8" })).toEqual({ kind: "REPLACE", lineId: "7", text: "Fanta", amount: 8 });
    expect(buildChange({ lineId: "7", text: "", sum: " " })).toEqual({ kind: "REMOVE", lineId: "7" });
    expect(buildChange({ lineId: "7", text: "Fanta", sum: "" })).toBeNull(); // a forgotten price is not a removal
    expect(buildChange({ lineId: null, text: "Bag", sum: "" })).toBeNull();
    expect(buildChange({ lineId: "7", text: "", sum: "8" })).toBeNull();
    expect(buildChange({ lineId: null, text: "Bag", sum: "abc" })).toBeNull();
  });
});
