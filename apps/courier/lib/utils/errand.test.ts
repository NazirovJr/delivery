import { amountToCollect } from "./cash";
import {
  canSetPurchase,
  errandLabel,
  getPickupPoint,
  isErrand,
  needsPurchase,
  payerLabel,
  purchaseBreakdown,
  validatePurchase,
} from "./errand";

const restaurant = { address: "Rudaki 1", location: { coordinates: [67.6, 39.5] } };

describe("errand kind", () => {
  it("tells errands from food orders", () => {
    expect(isErrand({ kind: "FOOD" })).toBe(false);
    expect(isErrand({})).toBe(false);
    expect(isErrand({ kind: "PARCEL" })).toBe(true);
    expect(errandLabel({ kind: "SHOPPING" })).toBe("Buy and bring");
    expect(errandLabel({ kind: "PARCEL" })).toBe("Parcel");
    expect(errandLabel({ kind: "FOOD" })).toBeNull();
  });
});

describe("getPickupPoint", () => {
  it("uses the restaurant for food", () => {
    const p = getPickupPoint({ kind: "FOOD", restaurant });
    expect(p.address).toBe("Rudaki 1");
    expect(p.location).toEqual({ latitude: 39.5, longitude: 67.6 });
    expect(p.anywhere).toBe(false);
  });

  it("uses the errand pickup point, not the service restaurant", () => {
    const p = getPickupPoint({
      kind: "PARCEL",
      pickupAddress: " Ayni 5 ",
      pickupLocation: { coordinates: [67.7, 39.4] },
      restaurant,
    });
    expect(p.address).toBe("Ayni 5");
    expect(p.location).toEqual({ latitude: 39.4, longitude: 67.7 });
  });

  it("shopping without a point is buy anywhere with no route", () => {
    const p = getPickupPoint({ kind: "SHOPPING", pickupAddress: null, pickupLocation: null, restaurant });
    expect(p.anywhere).toBe(true);
    expect(p.location).toBeUndefined();
  });

  it("shopping with only an address has no coordinates", () => {
    const p = getPickupPoint({ kind: "SHOPPING", pickupAddress: "Bazaar", restaurant });
    expect(p.anywhere).toBe(false);
    expect(p.location).toBeUndefined();
  });
});

describe("purchase", () => {
  it("validates the receipt amount", () => {
    expect(validatePurchase("", 500)).toEqual({ ok: false, error: "invalid" });
    expect(validatePurchase("abc", 500)).toEqual({ ok: false, error: "invalid" });
    expect(validatePurchase("0", 500)).toEqual({ ok: false, error: "invalid" });
    expect(validatePurchase("-5", 500)).toEqual({ ok: false, error: "invalid" });
    expect(validatePurchase("501", 500)).toEqual({ ok: false, error: "too_much" });
    expect(validatePurchase("500", 500)).toEqual({ ok: true, amount: 500 });
    expect(validatePurchase(" 12,5 ", 500)).toEqual({ ok: true, amount: 12.5 });
    expect(validatePurchase("9999", null)).toEqual({ ok: true, amount: 9999 });
  });

  it("builds the breakdown", () => {
    expect(purchaseBreakdown({ kind: "SHOPPING", purchaseAmount: 80, orderAmount: 15 })).toEqual({
      purchase: 80,
      delivery: 15,
      total: 95,
    });
    expect(purchaseBreakdown({ kind: "SHOPPING", purchaseAmount: null, orderAmount: 15 })).toBeNull();
  });

  it("blocks delivery of shopping without the amount", () => {
    expect(needsPurchase({ kind: "SHOPPING", purchaseAmount: null })).toBe(true);
    expect(needsPurchase({ kind: "SHOPPING", purchaseAmount: 10 })).toBe(false);
    expect(needsPurchase({ kind: "PARCEL" })).toBe(false);
    expect(needsPurchase({ kind: "FOOD" })).toBe(false);
  });

  it("allows entering the amount only while assigned or picked", () => {
    expect(canSetPurchase({ kind: "SHOPPING", orderStatus: "ASSIGNED" })).toBe(true);
    expect(canSetPurchase({ kind: "SHOPPING", orderStatus: "PICKED" })).toBe(true);
    expect(canSetPurchase({ kind: "SHOPPING", orderStatus: "DELIVERED" })).toBe(false);
    expect(canSetPurchase({ kind: "PARCEL", orderStatus: "PICKED" })).toBe(false);
  });
});

describe("payer and amount to collect", () => {
  it("labels who pays for a parcel", () => {
    expect(payerLabel("SENDER")).toBe("Sender pays");
    expect(payerLabel("RECIPIENT")).toBe("Recipient pays");
    expect(payerLabel(null)).toBeNull();
  });

  it("prefers the server amountToCollect", () => {
    expect(amountToCollect({ orderAmount: 15, amountToCollect: 95, paymentStatus: "PENDING" })).toBe(95);
    // the transfer covers the delivery, the purchase stays cash
    expect(amountToCollect({ orderAmount: 15, amountToCollect: 95, purchaseAmount: 80, transferStatus: "PENDING" })).toBe(80);
    expect(
      amountToCollect({ orderAmount: 15, purchaseAmount: 80, transferStatus: "CONFIRMED", paymentStatus: "PAID" }),
    ).toBe(80);
    expect(amountToCollect({ orderAmount: 15, amountToCollect: 15, transferStatus: "PENDING" })).toBe(0);
    expect(amountToCollect({ orderAmount: 15, amountToCollect: null })).toBe(15);
  });
});
