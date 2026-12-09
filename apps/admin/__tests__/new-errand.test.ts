import { buildErrandInput, errandIssues, ErrandForm, parseAmount } from "@/lib/utils/new-errand";
import { PHONE_PREFIX, Quote } from "@/lib/utils/new-order";
import { isErrand, orderMarks } from "@/lib/utils/order-marks";

const form = (over: Partial<ErrandForm> = {}): ErrandForm => ({
  phone: "+992 92 123 45 67",
  name: "Ali",
  customerFound: false,
  kind: "SHOPPING",
  details: "Bread and milk",
  pickupAddress: "",
  pickupPin: null,
  budget: "",
  address: "Rudaki 1",
  pin: { latitude: 39.5, longitude: 67.6 },
  otherRecipient: false,
  recipientPhone: PHONE_PREFIX,
  recipientName: "",
  payer: null,
  ...over,
});

const quote = (over: Partial<Quote> = {}): Quote => ({ available: true, fee: 15, runTimes: [], nextRuns: [], ...over });

describe("parseAmount", () => {
  it("reads spaces and a decimal comma", () => {
    expect(parseAmount("1 200")).toBe(1200);
    expect(parseAmount("12,505")).toBe(12.51);
  });
  it("rejects empty, zero and junk", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });
});

describe("errandIssues", () => {
  it("accepts a filled shopping errand", () => {
    expect(errandIssues(form(), quote(), 500)).toEqual([]);
  });

  it("asks for the list, the address and the point", () => {
    expect(errandIssues(form({ details: " a ", address: "", pin: null }))).toEqual(["details", "address", "pin"]);
  });

  it("checks the budget against the limit", () => {
    expect(errandIssues(form({ budget: "600" }), quote(), 500)).toEqual(["budget"]);
    expect(errandIssues(form({ budget: "x" }), quote(), 500)).toEqual(["budget"]);
    expect(errandIssues(form({ budget: "500" }), quote(), 500)).toEqual([]);
  });

  it("needs pickup address and point, the payer and a recipient for a parcel", () => {
    expect(errandIssues(form({ kind: "PARCEL" }))).toEqual(["pickup", "pickupPin", "recipientPhone", "payer"]);
    const ok = form({ kind: "PARCEL", pickupAddress: "Lenin 5", pickupPin: { latitude: 39.4, longitude: 67.5 }, recipientPhone: "921234568", payer: "SENDER" });
    expect(errandIssues(ok, quote())).toEqual([]);
  });

  it("blocks an address outside the zone and a scheduled errand without a time", () => {
    expect(errandIssues(form(), quote({ available: false }))).toEqual(["delivery"]);
    expect(errandIssues(form({ scheduled: true }), quote())).toEqual(["time"]);
  });
});

describe("buildErrandInput", () => {
  it("builds a shopping errand without parcel fields", () => {
    const input = buildErrandInput(form({ budget: "120,5", pickupAddress: " Bazaar " }), " 2nd floor ", " ring ", quote());
    expect(input).toMatchObject({
      phone: "+992921234567",
      kind: "SHOPPING",
      details: "Bread and milk",
      address: { deliveryAddress: "Rudaki 1", details: "2nd floor", latitude: 39.5, longitude: 67.6 },
      pickup: { address: "Bazaar", latitude: undefined },
      budget: 120.5,
      recipient: undefined,
      payer: undefined,
      instructions: "ring",
      scheduledFor: undefined,
    });
  });

  it("builds a parcel with pickup, recipient and payer", () => {
    const input = buildErrandInput(
      form({ kind: "PARCEL", pickupAddress: "Lenin 5", pickupPin: { latitude: 39.4, longitude: 67.5 }, recipientPhone: "921234568", recipientName: "Vali", payer: "RECIPIENT" }),
      "",
      "",
      quote(),
    );
    expect(input.pickup).toEqual({ address: "Lenin 5", latitude: 39.4, longitude: 67.5 });
    expect(input.recipient).toEqual({ name: "Vali", phone: "+992921234568" });
    expect(input.payer).toBe("RECIPIENT");
  });

  it("sends the chosen time of a scheduled errand", () => {
    const at = Date.parse("2026-12-10T10:00:00Z");
    expect(buildErrandInput(form({ scheduled: true, slot: at }), "", "", quote()).scheduledFor).toBe("2026-12-10T10:00:00.000Z");
  });
});

describe("errand marks", () => {
  it("recognises errands by kind", () => {
    expect(isErrand({ kind: "PARCEL" })).toBe(true);
    expect(isErrand({ kind: "SHOPPING" })).toBe(true);
    expect(isErrand({ kind: "FOOD" })).toBe(false);
    expect(isErrand({})).toBe(false);
  });

  it("never offers «order is ready» for an errand", () => {
    const o = { orderStatus: "ACCEPTED", restaurant: { officeRun: true } };
    expect(orderMarks(o).canMarkReady).toBe(true);
    expect(orderMarks({ ...o, kind: "SHOPPING" }).canMarkReady).toBe(false);
    expect(orderMarks({ ...o, kind: "SHOPPING" }).errand).toBe(true);
  });
});
