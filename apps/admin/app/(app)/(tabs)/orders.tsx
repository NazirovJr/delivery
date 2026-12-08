import { useQuery } from "@apollo/client";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FlatList, RefreshControl, View } from "react-native";

import { OFFICE_ORDERS } from "@/lib/apollo/documents";
import { useOrderEvents } from "@/lib/hooks/useOffice";
import { Empty, ErrorState, LiveOffNotice, Loading, Screen } from "@/lib/ui/common";
import { AppBar, Card, Chip, ChipRow, DText, formatPrice, Icon, space, useDastras } from "@/lib/ui/dastras";
import { OfficeOrder, OfficeRunPill, OrderStatusPill } from "@/lib/ui/order-parts";
import { fmtWhen } from "@dastras/core";
import { withCapability } from "@/lib/ui/RequireCapability";

const SEGMENTS = ["officeQueue", "unassigned", "active"] as const;
type Segment = (typeof SEGMENTS)[number];
const LABEL: Record<Segment, string> = { officeQueue: "orders.queue", unassigned: "orders.unassigned", active: "orders.active" };
const EMPTY: Record<Segment, string> = { officeQueue: "orders.emptyQueue", unassigned: "orders.emptyUnassigned", active: "orders.emptyActive" };

function Orders() {
  const { t } = useTranslation();
  const { c } = useDastras();
  const [segment, setSegment] = useState<Segment>("unassigned");

  // All three lists are loaded so the chips can show counts.
  const lists = {
    officeQueue: useQuery<{ officeOrders: OfficeOrder[] }>(OFFICE_ORDERS, { variables: { queue: "officeQueue" }, fetchPolicy: "cache-and-network" }),
    unassigned: useQuery<{ officeOrders: OfficeOrder[] }>(OFFICE_ORDERS, { variables: { queue: "unassigned" }, fetchPolicy: "cache-and-network" }),
    active: useQuery<{ officeOrders: OfficeOrder[] }>(OFFICE_ORDERS, { variables: { queue: "active" }, fetchPolicy: "cache-and-network" }),
  };
  const { failed: liveOff } = useOrderEvents(() => SEGMENTS.forEach((s) => void lists[s].refetch()));

  const current = lists[segment];
  const orders = current.data?.officeOrders ?? [];

  return (
    <Screen>
      <AppBar title={t("orders.title")} style={{ paddingHorizontal: space[4] }} />
      {liveOff ? <LiveOffNotice label={t("common.liveOff")} /> : null}
      <ChipRow style={{ paddingHorizontal: space[4], paddingBottom: space[2] }}>
        {SEGMENTS.map((s) => {
          const n = lists[s].data?.officeOrders.length;
          return <Chip key={s} label={`${t(LABEL[s])}${n ? ` · ${n}` : ""}`} selected={segment === s} onPress={() => setSegment(s)} />;
        })}
      </ChipRow>
      {current.loading && !current.data ? (
        <Loading />
      ) : current.error && !current.data ? (
        <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void current.refetch()} />
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(o) => o._id}
          contentContainerStyle={{ padding: space[4], gap: space[3], flexGrow: 1 }}
          ListEmptyComponent={<Empty text={t(EMPTY[segment])} />}
          refreshControl={<RefreshControl refreshing={current.networkStatus === 4} onRefresh={() => void current.refetch()} tintColor={c.blue} />}
          renderItem={({ item }) => <OrderCard order={item} />}
        />
      )}
    </Screen>
  );
}

function OrderCard({ order }: { order: OfficeOrder }) {
  const { t } = useTranslation();
  const { c } = useDastras();
  return (
    <Card onPress={() => router.push({ pathname: "/order/[id]", params: { id: order._id } })}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[2] }}>
        <DText variant="h3" style={{ flexShrink: 1 }} numberOfLines={1}>{order.restaurant?.name ?? t("common.unknown")}</DText>
        <OrderStatusPill status={order.orderStatus} />
      </View>
      <DText variant="caption" color="inkMuted" style={{ marginTop: 2 }}>
        {`${t("orders.numberPrefix")} ${order.orderId ?? ""} · ${fmtWhen(order.createdAt)}`}
      </DText>
      {order.restaurant?.officeRun ? <View style={{ marginTop: space[2], alignSelf: "flex-start" }}><OfficeRunPill restaurant={order.restaurant} /></View> : null}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space[3] }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], flexShrink: 1 }}>
          <Icon name="scooter" size={18} color={c.inkMuted} />
          <DText variant="caption" color="inkMuted" numberOfLines={1} style={{ flexShrink: 1 }}>
            {order.rider?.name ?? t("orders.noCourier")}
          </DText>
        </View>
        <DText variant="price">{formatPrice(order.orderAmount ?? 0, t("common.currency"))}</DText>
      </View>
    </Card>
  );
}

export default withCapability("dispatch", Orders);
