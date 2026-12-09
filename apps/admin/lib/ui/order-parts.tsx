import { useTranslation } from "react-i18next";
import { View } from "react-native";

import type { OfficeOrderQuery } from "@/lib/gql/graphql";
import type { Strict } from "@/lib/gql/strict";
import { DText, formatPrice, space, StatusPill } from "@/lib/ui/dastras";
import { isErrand } from "@/lib/utils/order-marks";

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

// «Купи и привези» / «Посылка» for errands, nothing for food.
export function ErrandPill({ order }: { order?: { kind?: string | null } }) {
  const { t } = useTranslation();
  return order && isErrand(order) ? <StatusPill label={t(`errand.kind.${order.kind}`)} tone="blue" /> : null;
}

// What to buy / hand over, where from, the customer's estimate and the courier's receipt.
export function ErrandInfo({ order }: { order: OfficeOrder }) {
  const { t } = useTranslation();
  const cur = t("common.currency");
  const rows: [string, string | null | undefined][] = [
    [order.kind === "PARCEL" ? "errand.pickupFrom" : "errand.buyAt", order.pickupAddress],
    ["errand.budget", order.errandBudget ? formatPrice(order.errandBudget, cur) : null],
    ["errand.purchase", order.purchaseAmount != null ? formatPrice(order.purchaseAmount, cur) : null],
    ["errand.payer", order.payer ? t(`errand.payerOf.${order.payer}`, { defaultValue: order.payer }) : null],
  ];
  return (
    <View style={{ marginTop: space[3], gap: space[1] }}>
      <DText variant="body">{order.errandDetails ?? ""}</DText>
      {rows.filter(([, v]) => !!v).map(([k, v]) => (
        <DText key={k} variant="caption" color="inkMuted">{`${t(k)}: ${v}`}</DText>
      ))}
      {order.kind === "SHOPPING" && order.purchaseAmount == null ? <DText variant="caption" color="inkMuted">{t("errand.noPurchase")}</DText> : null}
    </View>
  );
}

// «Взять с клиента»: purchase plus delivery.
export function ErrandCollect({ order }: { order: OfficeOrder }) {
  const { t } = useTranslation();
  const cur = t("common.currency");
  return (
    <View style={{ marginTop: space[2], gap: space[1] }}>
      {order.purchaseAmount != null ? (
        <DText color="inkMuted">{`${t("errand.purchase")}: ${formatPrice(order.purchaseAmount, cur)} + ${t("order.delivery")}: ${formatPrice(order.orderAmount ?? 0, cur)}`}</DText>
      ) : null}
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <DText variant="h3">{t("errand.collect")}</DText>
        <DText variant="price">{formatPrice(order.amountToCollect ?? order.orderAmount ?? 0, cur)}</DText>
      </View>
    </View>
  );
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
