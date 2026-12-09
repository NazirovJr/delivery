import { orderLandmark } from "./order-landmark";

describe("orderLandmark", () => {
  it("returns the note when it adds something", () => {
    expect(orderLandmark({ deliveryAddress: "Rudaki 1", details: " blue gate " })).toBe("blue gate");
  });

  it("hides empty notes and copies of the address", () => {
    expect(orderLandmark({ deliveryAddress: "Rudaki 1", details: "" })).toBe("");
    expect(orderLandmark({ deliveryAddress: "Rudaki 1", details: "Rudaki 1" })).toBe("");
    expect(orderLandmark(null)).toBe("");
  });
});
