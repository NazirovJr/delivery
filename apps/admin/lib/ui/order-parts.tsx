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
  restaurant?: { _id: string; name?: string | null; phone?: string | null; address?: string | null; officeRun?: boolean | null; createdByName?: string | null } | null;
  deliveryAddress?: { deliveryAddress?: string | null; details?: string | null } | null;
  items?: OrderItem[] | null;
  user?: { _id: string; name?: string | null; phone?: string | null } | null;
  rider?: { _id: string; name?: string | null; phone?: string | null } | null;
};

// «Нет аккаунта · создан офисом: Имя» for merchants without a staff account.
export function OfficeRunPill({ restaurant }: { restaurant?: OfficeOrder["restaurant"] }) {
  const { t } = useTranslation();
  if (!restaurant?.officeRun) return null;
  return <StatusPill label={restaurant.createdByName ? t("orders.officeRunBy", { name: restaurant.createdByName }) : t("orders.officeRun")} tone="saffron" />;
}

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
