import type { IOrder } from "@/lib/utils/interfaces/order.interface";

type ContactOrder = Pick<IOrder, "user" | "recipientName" | "recipientPhone" | "source">;

// Who the courier calls at the door: the recipient when the order is for someone else.
export const getOrderContacts = (order: ContactOrder) => {
  const recipientName = order.recipientName?.trim() || "";
  const recipientPhone = order.recipientPhone?.trim() || "";
  const hasRecipient = !!(recipientName || recipientPhone);
  const customerPhone = order.user?.phone?.trim() || "";
  return {
    hasRecipient,
    isOffice: order.source === "OFFICE",
    recipientName,
    recipientPhone,
    callPhone: (hasRecipient && recipientPhone) || customerPhone,
    customerName: order.user?.name?.trim() || "",
    customerPhone,
  };
};
