import {
  amountToCollect,
  cashLimitShare,
  cashLimitState,
  cashPollInterval,
  CASH_BLOCKED_POLL_MS,
  paymentLabel,
  transferActions,
  transferHint,
  transferPill,
} from "./cash";

describe("cashLimitState", () => {
  it("has no state without a limit", () => {
    expect(cashLimitShare(500, null)).toBeNull();
    expect(cashLimitShare(500, 0)).toBeNull();
    expect(cashLimitState(500, null)).toBe("none");
  });

  it("warns from 80% and blocks from 100%", () => {
    expect(cashLimitState(100, 1000)).toBe("ok");
    expect(cashLimitState(799, 1000)).toBe("ok");
    expect(cashLimitState(800, 1000)).toBe("warning");
    expect(cashLimitState(999, 1000)).toBe("warning");
    expect(cashLimitState(1000, 1000)).toBe("blocked");
    expect(cashLimitState(1500, 1000)).toBe("blocked");
  });

  it("returns the share, floored at zero", () => {
    expect(cashLimitShare(250, 1000)).toBe(0.25);
    expect(cashLimitShare(-5, 1000)).toBe(0);
  });
});

describe("transferActions", () => {
  const picked = { orderStatus: "PICKED", transferStatus: null };

  it("offers the mark only for a picked, unmarked order with transfers enabled", () => {
    expect(transferActions(picked, true).canMark).toBe(true);
    expect(transferActions(picked, false).canMark).toBe(false);
    expect(transferActions({ ...picked, orderStatus: "ASSIGNED" }, true).canMark).toBe(false);
    expect(transferActions({ ...picked, transferStatus: "PENDING" }, true).canMark).toBe(false);
  });

  it("allows to unmark only while the office has not decided", () => {
    expect(transferActions({ ...picked, transferStatus: "PENDING" }).canUnmark).toBe(true);
    expect(transferActions({ ...picked, transferStatus: "CONFIRMED" }).canUnmark).toBe(false);
    expect(transferActions(picked).canUnmark).toBe(false);
  });
});

describe("amountToCollect", () => {
  it("is the order amount for a plain cash order", () => {
    expect(amountToCollect({ orderAmount: 120, paymentStatus: "PENDING" })).toBe(120);
    expect(amountToCollect({ orderAmount: "45.5" })).toBe(45.5);
  });

  it("is zero when paid or paid by transfer", () => {
    expect(amountToCollect({ orderAmount: 120, paymentStatus: "PAID" })).toBe(0);
    expect(amountToCollect({ orderAmount: 120, transferStatus: "PENDING" })).toBe(0);
    expect(amountToCollect({ orderAmount: 120, transferStatus: "CONFIRMED" })).toBe(0);
  });

  it("is the full amount again when the office rejected the transfer", () => {
    expect(amountToCollect({ orderAmount: 120, transferStatus: "REJECTED" })).toBe(120);
  });

  it("is zero for a broken amount", () => {
    expect(amountToCollect({ orderAmount: "abc" })).toBe(0);
    expect(amountToCollect({})).toBe(0);
  });
});

describe("transfer pill and hint", () => {
  it("maps each status to a pill", () => {
    expect(transferPill({ transferStatus: null })).toBeNull();
    expect(transferPill({ transferStatus: "PENDING" })?.tone).toBe("saffron");
    expect(transferPill({ transferStatus: "CONFIRMED" })?.label).toBe("Transfer confirmed");
    expect(transferPill({ transferStatus: "REJECTED" })?.tone).toBe("danger");
  });

  it("tells what to do with the money", () => {
    expect(transferHint({ transferStatus: "PENDING" })).toBe("Do not take cash");
    expect(transferHint({ transferStatus: "CONFIRMED" })).toBeNull();
    expect(transferHint({ transferStatus: "CONFIRMED", kind: "SHOPPING" })).toBe(
      "Delivery is paid: take cash for the purchase only",
    );
    expect(transferHint({ transferStatus: "REJECTED", orderStatus: "PICKED" })).toBe(
      "The office did not confirm the transfer, take cash",
    );
    expect(transferHint({ transferStatus: "REJECTED", orderStatus: "DELIVERED" })).toBe(
      "The amount is recorded to you as cash",
    );
  });
});

describe("paymentLabel", () => {
  it("separates transfer from cash", () => {
    expect(paymentLabel({ paymentMethod: "TRANSFER" })).toBe("Paid by transfer");
    expect(paymentLabel({ paymentMethod: "COD", transferStatus: "REJECTED" })).toBe("Paid by transfer");
    expect(paymentLabel({ paymentMethod: "COD" })).toBe("Paid in cash");
    expect(paymentLabel({})).toBe("Paid in cash");
  });
});

describe("cashPollInterval", () => {
  it("polls only while the limit blocks new orders", () => {
    expect(cashPollInterval(1000, 1000)).toBe(CASH_BLOCKED_POLL_MS);
    expect(cashPollInterval(500, 1000)).toBe(0);
    expect(cashPollInterval(500, null)).toBe(0);
    expect(cashPollInterval(undefined, 1000)).toBe(0);
  });
});
