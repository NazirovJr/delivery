import { buildReleaseReason, getOrderActions } from "./order-actions";

describe("getOrderActions", () => {
  it("assigned: ready banner only when readyAt is set, release always", () => {
    expect(getOrderActions({ orderStatus: "ASSIGNED" })).toMatchObject({
      showReadyBanner: false,
      canRelease: true,
      canMarkArrived: false,
    });
    expect(getOrderActions({ orderStatus: "ASSIGNED", readyAt: "1" }).showReadyBanner).toBe(true);
  });

  it("picked: arrived first, then no-answer, then notice", () => {
    expect(getOrderActions({ orderStatus: "PICKED" })).toMatchObject({
      canRelease: false,
      canMarkArrived: true,
      canMarkNoAnswer: false,
    });
    expect(getOrderActions({ orderStatus: "PICKED", arrivedAt: "1" })).toMatchObject({
      canMarkArrived: false,
      canMarkNoAnswer: true,
      noAnswerSent: false,
    });
    expect(getOrderActions({ orderStatus: "PICKED", arrivedAt: "1", noAnswerAt: "2" })).toMatchObject({
      canMarkNoAnswer: false,
      noAnswerSent: true,
    });
  });

  it("offers nothing for other statuses", () => {
    expect(getOrderActions({ orderStatus: "DELIVERED", arrivedAt: "1" })).toEqual({
      showReadyBanner: false,
      canRelease: false,
      canMarkArrived: false,
      canMarkNoAnswer: false,
      noAnswerSent: false,
    });
  });
});

describe("buildReleaseReason", () => {
  it("requires a reason", () => {
    expect(buildReleaseReason(null, "x")).toBeNull();
  });
  it("uses the fixed label for preset reasons", () => {
    expect(buildReleaseReason("Too far", "ignored")).toBe("Too far");
  });
  it("requires text for Other", () => {
    expect(buildReleaseReason("Other", "  ")).toBeNull();
    expect(buildReleaseReason("Other", " flat tire ")).toBe("flat tire");
  });
});
