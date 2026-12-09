import {
  getPushTapTarget,
  isOfficeChatPush,
  isOrderChatPush,
} from "./push-target";

describe("push tap target", () => {
  it("opens the office chat for the type the backend sends", () => {
    expect(getPushTapTarget({ type: "office_chat" })).toEqual({
      screen: "office-chat",
    });
  });

  it("keeps accepting the legacy office type", () => {
    expect(getPushTapTarget({ type: "office_message" })).toEqual({
      screen: "office-chat",
    });
  });

  it("does not treat an office push as an order, even with an id in it", () => {
    expect(getPushTapTarget({ type: "office_chat", _id: "order-1" })).toEqual({
      screen: "office-chat",
    });
  });

  it("opens the order chat for a customer message", () => {
    expect(getPushTapTarget({ type: "chat", _id: "order-1" })).toEqual({
      screen: "order-chat",
      orderId: "order-1",
    });
    expect(getPushTapTarget({ type: "chat", orderId: 7 })).toEqual({
      screen: "order-chat",
      orderId: "7",
    });
  });

  it("opens the order for any other push that names one", () => {
    expect(getPushTapTarget({ type: "order", _id: "order-1" })).toEqual({
      screen: "order-detail",
      orderId: "order-1",
    });
  });

  it("opens nothing when there is no office type and no order id", () => {
    expect(getPushTapTarget({ type: "chat" })).toBeNull();
    expect(getPushTapTarget({})).toBeNull();
    expect(getPushTapTarget(undefined)).toBeNull();
  });
});

describe("push kind", () => {
  it("keeps office pushes out of the order chat unread count", () => {
    expect(isOrderChatPush({ type: "office_chat" })).toBe(false);
    expect(isOrderChatPush({ type: "office_message" })).toBe(false);
    expect(isOfficeChatPush({ type: "office_chat" })).toBe(true);
  });

  it("counts only customer messages as order chat", () => {
    expect(isOrderChatPush({ type: "chat" })).toBe(true);
    expect(isOfficeChatPush({ type: "chat" })).toBe(false);
    expect(isOrderChatPush(null)).toBe(false);
  });
});
