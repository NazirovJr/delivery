import { noAnswerFirst, orderMarks } from "@/lib/utils/order-marks";

const T0 = "2026-12-09T10:00:00Z";
const at = (min: number) => Date.parse(T0) + min * 60000;

describe("orderMarks", () => {
  it("lists set marks in order", () => {
    const m = orderMarks({ orderStatus: "ASSIGNED", readyAt: T0, arrivedAt: T0 });
    expect(m.marks.map((x) => x.key)).toEqual(["ready", "arrived"]);
    expect(m.noAnswer).toBe(false);
  });

  it("flags no-answer only while the order is open", () => {
    expect(orderMarks({ orderStatus: "PICKED", noAnswerAt: T0 }).noAnswer).toBe(true);
    expect(orderMarks({ orderStatus: "DELIVERED", noAnswerAt: T0 }).noAnswer).toBe(false);
  });

  it("flags a silent merchant after 5 minutes, not for office-run merchants", () => {
    const o = { orderStatus: "PENDING", createdAt: T0 };
    expect(orderMarks(o, at(4)).merchantSilent).toBe(false);
    expect(orderMarks(o, at(6)).merchantSilent).toBe(true);
    expect(orderMarks({ ...o, restaurant: { officeRun: true } }, at(6)).merchantSilent).toBe(false);
    expect(orderMarks({ ...o, orderStatus: "ACCEPTED" }, at(6)).merchantSilent).toBe(false);
  });

  it("allows marking ready only for office-run, accepted, not yet ready", () => {
    const o = { orderStatus: "ACCEPTED", restaurant: { officeRun: true } };
    expect(orderMarks(o).canMarkReady).toBe(true);
    expect(orderMarks({ ...o, readyAt: T0 }).canMarkReady).toBe(false);
    expect(orderMarks({ ...o, orderStatus: "PENDING" }).canMarkReady).toBe(false);
    expect(orderMarks({ ...o, restaurant: { officeRun: false } }).canMarkReady).toBe(false);
  });
});

describe("noAnswerFirst", () => {
  it("moves no-answer orders up and keeps the rest in place", () => {
    const list = [{ id: 1 }, { id: 2, noAnswerAt: T0 }, { id: 3 }, { id: 4, noAnswerAt: T0 }];
    expect(noAnswerFirst(list).map((o) => o.id)).toEqual([2, 4, 1, 3]);
  });
});
