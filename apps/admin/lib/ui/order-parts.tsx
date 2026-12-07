import { useTranslation } from "react-i18next";

import { StatusPill } from "@/lib/ui/dastras";

export type OrderItem = {
  _id: string;
  title?: string | null;
  quantity?: number | null;
  specialInstructions?: string | null;
  variation?: { _id: string; title?: string | null; price?: number | null; discounted?: number | null } | null;
  addons?: { _id: string; title?: string | null; options?: { _id: string; title?: string | null; price?: number | null }[] | null }[] | null;
};

export type OfficeOrder = {
  _id: string;
  orderId?: string | null;
  orderStatus?: string | null;
  orderAmount?: number | null;
  deliveryCharges?: number | null;
  tipping?: number | null;
  taxationAmount?: number | null;
  discountAmount?: number | null;
  deliveryType?: string | null;
  isPickedUp?: boolean | null;
  instructions?: string | null;
  reason?: string | null;
  createdAt?: string | null;
  restaurant?: { _id: string; name?: string | null; phone?: string | null; address?: string | null } | null;
  deliveryAddress?: { deliveryAddress?: string | null; details?: string | null } | null;
  items?: OrderItem[] | null;
  user?: { _id: string; name?: string | null; phone?: string | null } | null;
  rider?: { _id: string; name?: string | null; phone?: string | null } | null;
};

// The contract has no «office-run» flag on Order: remember which orders came through the officeQueue list.
export const officeRunIds = new Set<string>();

const TONES: Record<string, "blue" | "saffron" | "neutral" | "danger"> = {
  PENDING: "saffron",
  ACCEPTED: "blue",
  ASSIGNED: "blue",
  PICKED: "blue",
  DELIVERED: "neutral",
  CANCELLED: "danger",
  CANCELLEDBYREST: "danger",
};

export function OrderStatusPill({ status }: { status?: string | null }) {
  const { t } = useTranslation();
  if (!status) return null;
  return <StatusPill label={t(`status.${status}`, { defaultValue: status })} tone={TONES[status] ?? "neutral"} />;
}

export const isClosed = (status?: string | null) => ["DELIVERED", "CANCELLED", "CANCELLEDBYREST"].includes(status ?? "");
