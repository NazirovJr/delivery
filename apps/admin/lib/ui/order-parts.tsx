import { useTranslation } from "react-i18next";

import type { OfficeOrderQuery } from "@/lib/gql/graphql";
import type { Strict } from "@/lib/gql/strict";
import { StatusPill } from "@/lib/ui/dastras";

export type OfficeOrder = NonNullable<OfficeOrderQuery["officeOrder"]>;
export type OrderItem = NonNullable<NonNullable<OfficeOrder["items"]>[number]>;

// «Нет аккаунта · создан офисом: Имя» for merchants without a staff account.
export function OfficeRunPill({ restaurant }: { restaurant?: OfficeOrder["restaurant"] }) {
  const { t } = useTranslation();
  if (!restaurant?.officeRun) return null;
  return <StatusPill label={restaurant.createdByName ? t("orders.officeRunBy", { name: restaurant.createdByName }) : t("orders.officeRun")} tone="saffron" />;
}

export function OwnDeliveryPill({ order }: { order?: { ownDelivery?: boolean | null } }) {
  const { t } = useTranslation();
  return order?.ownDelivery ? <StatusPill label={t("order.ownDelivery")} tone="saffron" /> : null;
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
