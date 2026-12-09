import { useQuery } from "@apollo/client";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, FlatList, RefreshControl, View } from "react-native";

import { OFFICE_ORDERS, OFFICE_TRANSFERS } from "@/lib/apollo/documents";
import { ORDERS_PAGE } from "@/lib/apollo/order-cache";
import { usePaging, useOrderEvents } from "@/lib/hooks/useOffice";
import { Empty, ErrorState, LiveOffNotice, Loading, Screen } from "@/lib/ui/common";
import { AppBar, Button, Card, Chip, ChipRow, DText, formatPrice, Icon, space, StatusPill, useDastras } from "@/lib/ui/dastras";
import { ErrandPill, OfficeOrder, OfficeRunPill, OrderStatusPill, OwnDeliveryPill } from "@/lib/ui/order-parts";
import { fmtWhen } from "@dastras/core";
import { noAnswerFirst, orderMarks, scheduleWhen } from "@/lib/utils/order-marks";
import { withCapability } from "@/lib/ui/RequireCapability";

const SEGMENTS = ["officeQueue", "unassigned", "active"] as const;
type Segment = (typeof SEGMENTS)[number];
const LABEL: Record<Segment, string> = { officeQueue: "orders.queue", unassigned: "orders.unassigned", active: "orders.active" };
const EMPTY: Record<Segment, string> = { officeQueue: "orders.emptyQueue", unassigned: "orders.emptyUnassigned", active: "orders.emptyActive" };

// One queue: the first page from the query, the rest on scroll; events keep it current through the cache.
function useQueue(queue: Segment) {
  const q = useQuery(OFFICE_ORDERS, { variables: { queue, limit: ORDERS_PAGE }, fetchPolicy: "cache-and-network" });
  const raw = q.data?.officeOrders ?? [];
  const items = queue === "officeQueue" ? raw : noAnswerFirst(raw);
  return { q, items, ...usePaging(q, items, "officeOrders", ORDERS_PAGE, queue) };
}

function Orders() {
  const { t } = useTranslation();
  const { c } = useDastras();
  const [segment, setSegment] = useState<Segment>("unassigned");

  // All three lists are loaded so the chips can show counts.
  const lists = { officeQueue: useQueue("officeQueue"), unassigned: useQueue("unassigned"), active: useQueue("active") };
  const { failed: liveOff } = useOrderEvents(() => SEGMENTS.forEach((s) => void lists[s].refresh()));

  const pendingTransfers = useQuery(OFFICE_TRANSFERS, { variables: { status: "PENDING", limit: 100 }, fetchPolicy: "cache-and-network" }).data?.officeTransfers.length ?? 0;

  const current = lists[segment];
  const { q } = current;

  return (
    <Screen>
      <AppBar
        title={t("orders.title")}
        style={{ paddingHorizontal: space[4] }}
        actions={
          <View style={{ flexDirection: "row", gap: space[2] }}>
            <Button label={`${t("transfers.button")}${pendingTransfers ? ` · ${pendingTransfers}` : ""}`} variant={pendingTransfers ? "secondary" : "quiet"} size="sm" icon="cash" onPress={() => router.push("/transfers")} />
            <Button label={t("neworder.button")} variant="primary" size="sm" icon="plus" onPress={() => router.push("/order/new")} />
          </View>
        }
      />
      {liveOff ? <LiveOffNotice label={t("common.liveOff")} /> : null}
      <ChipRow style={{ paddingHorizontal: space[4], paddingBottom: space[2] }}>
        {SEGMENTS.map((s) => {
          const n = lists[s].items.length;
          return <Chip key={s} label={`${t(LABEL[s])}${n ? ` · ${n}${lists[s].hasMore ? "+" : ""}` : ""}`} selected={segment === s} onPress={() => setSegment(s)} />;
        })}
      </ChipRow>
      {q.loading && !q.data ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void current.refresh()} />
      ) : (
        <FlatList
          data={current.items}
          keyExtractor={(o) => o._id}
          contentContainerStyle={{ padding: space[4], gap: space[3], flexGrow: 1 }}
          ListEmptyComponent={<Empty text={t(EMPTY[segment])} />}
          onEndReached={() => void current.loadMore()}
          onEndReachedThreshold={0.5}
          ListFooterComponent={current.hasMore ? <ActivityIndicator color={c.blue} style={{ padding: space[3] }} /> : null}
          refreshControl={<RefreshControl refreshing={q.networkStatus === 4} onRefresh={() => void current.refresh()} tintColor={c.blue} />}
          renderItem={({ item }) => <OrderCard order={item} />}
        />
      )}
    </Screen>
  );
}

function OrderCard({ order }: { order: OfficeOrder }) {
  const { t } = useTranslation();
  const { c } = useDastras();
  const { marks, scheduled, waiting, ownDelivery, errand } = orderMarks(order);
  return (
    <Card onPress={() => router.push({ pathname: "/order/[id]", params: { id: order._id } })}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[2] }}>
        <DText variant="h3" style={{ flexShrink: 1 }} numberOfLines={1}>{order.restaurant?.name ?? t("common.unknown")}</DText>
        <OrderStatusPill status={order.orderStatus} />
      </View>
      <DText variant="caption" color="inkMuted" style={{ marginTop: 2 }}>
        {`${t("orders.numberPrefix")} ${order.orderId ?? ""} · ${fmtWhen(order.createdAt)}`}
      </DText>
      {order.restaurant?.officeRun || ownDelivery || errand || marks.length || scheduled || order.deliveryAreaTitle ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], marginTop: space[2] }}>
          <OfficeRunPill restaurant={order.restaurant} />
          <ErrandPill order={order} />
          <OwnDeliveryPill order={order} />
          {order.deliveryAreaTitle ? <StatusPill label={order.deliveryAreaTitle} tone="blue" /> : null}
          {scheduled ? <StatusPill label={`${t("sched.tag")} · ${scheduleWhen(order.scheduledFor, t)}`} tone="blue" /> : null}
          {waiting ? <StatusPill label={t("sched.waiting")} tone="neutral" /> : null}
          {marks.map((m) => <StatusPill key={m.key} label={t(`orders.tag${m.key[0].toUpperCase()}${m.key.slice(1)}`)} tone={m.key === "noAnswer" ? "danger" : "blue"} />)}
        </View>
      ) : null}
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
