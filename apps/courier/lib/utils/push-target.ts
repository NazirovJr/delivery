type PushData = Record<string, unknown> | null | undefined;

export type PushTapTarget =
  | { screen: "office-chat" }
  | { screen: "order-chat"; orderId: string }
  | { screen: "order-detail"; orderId: string };

// The backend sends "office_chat"; "office_message" is the name older app code expected.
const OFFICE_CHAT_TYPES: unknown[] = ["office_chat", "office_message"];

export const isOfficeChatPush = (data: PushData) =>
  OFFICE_CHAT_TYPES.includes(data?.type);

export const isOrderChatPush = (data: PushData) => data?.type === "chat";

// Where a tap on a push leads, or null when the push carries nothing to open.
export const getPushTapTarget = (data: PushData): PushTapTarget | null => {
  if (isOfficeChatPush(data)) return { screen: "office-chat" };
  const rawOrderId = data?._id ?? data?.orderId;
  if (typeof rawOrderId !== "string" && typeof rawOrderId !== "number") {
    return null;
  }
  const orderId = String(rawOrderId);
  return isOrderChatPush(data)
    ? { screen: "order-chat", orderId }
    : { screen: "order-detail", orderId };
};
