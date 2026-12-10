import { ApolloError, useMutation, useQuery } from "@apollo/client";
import { router, useLocalSearchParams } from "expo-router";
import { ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  OFFICE_ACCEPT_ORDER,
  OFFICE_ASSIGN_RIDER,
  OFFICE_ORDER_DELIVERED,
  OFFICE_CANCEL_ORDER,
  OFFICE_HANDED_OVER,
  OFFICE_MARK_TRANSFER,
  OFFICE_ORDER,
  OFFICE_ORDER_READY,
  OFFICE_REJECT_ORDER,
  OFFICE_TRANSFER_SETTINGS,
  OFFICE_UNMARK_TRANSFER,
  RIDER_SUGGESTIONS,
} from "@/lib/apollo/documents";
import { useAuth } from "@/lib/context/auth";
import { useOrderEvents } from "@/lib/hooks/useOffice";
import { Empty, ErrorState, LiveOffNotice, Loading, Screen, Sheet, TextField } from "@/lib/ui/common";
import {
  AppBar, Button, Card, Chip, ChipRow, DText, formatDistance, formatPrice, Icon, IconButton, OptionRow, radius, space, StatusPill, useDastras,
} from "@/lib/ui/dastras";
import { ErrandCollect, ErrandInfo, ErrandPill, isClosed, OfficeOrder, OfficeRunPill, OrderStatusPill, OwnDeliveryPill } from "@/lib/ui/order-parts";
import { callNumber } from "@/lib/utils/call-number";
import { ratingLabel } from "@/lib/utils/office-ratings";
import { fmtDateTime, fmtTime } from "@dastras/core";
import type { RiderSuggestionsQuery } from "@/lib/gql/graphql";
import type { Strict } from "@/lib/gql/strict";
import { canMarkTransfer, canUnmarkTransfer, isTransfer, showTransfer } from "@/lib/utils/cash";
import { itemTotal } from "@/lib/utils/format";
import { orderMarks, scheduleWhen } from "@/lib/utils/order-marks";
import { withCapability } from "@/lib/ui/RequireCapability";

type Suggestion = Strict<RiderSuggestionsQuery>["riderSuggestions"][number];

const ACCEPT_MINUTES = [10, 15, 20, 30, 45, 60];

function Alarm({ text, children }: { text: string; children: ReactNode }) {
  const { c } = useDastras();
  return (
    <View style={{ backgroundColor: c.dangerSoft, borderRadius: radius.md, padding: space[3], gap: space[2] }}>
      <DText variant="bodyStrong" color="danger">{text}</DText>
      {children}
    </View>
  );
}

function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { c } = useDastras();
  const { can } = useAuth();
  const insets = useSafeAreaInsets();
  const { data, loading, error, refetch } = useQuery(OFFICE_ORDER, {
    variables: { id },
    fetchPolicy: "cache-and-network",
  });
  const { failed: liveOff } = useOrderEvents(() => void refetch());

  const [sheet, setSheet] = useState<null | "accept" | "reject" | "assign" | "cancel" | "transfer">(null);
  const [minutes, setMinutes] = useState(20);
  const [reason, setReason] = useState("");
  const [transferNote, setTransferNote] = useState("");

  const fail = (e: ApolloError) => Alert.alert(e.graphQLErrors?.[0]?.message || t("common.error"));
  const done = () => { setSheet(null); setReason(""); };
  const [accept, accepting] = useMutation(OFFICE_ACCEPT_ORDER, { onCompleted: done, onError: fail });
  const [reject, rejecting] = useMutation(OFFICE_REJECT_ORDER, { onCompleted: done, onError: fail });
  const [cancel, cancelling] = useMutation(OFFICE_CANCEL_ORDER, { onCompleted: done, onError: fail });
  const [handOver, handingOver] = useMutation(OFFICE_HANDED_OVER, { onError: fail });
  const [markDelivered, markingDelivered] = useMutation(OFFICE_ORDER_DELIVERED, { onError: fail });
  const [markReady, markingReady] = useMutation(OFFICE_ORDER_READY, { onError: fail });
  const [markTransfer, markingTransfer] = useMutation(OFFICE_MARK_TRANSFER, { onCompleted: () => { setSheet(null); setTransferNote(""); }, onError: fail });
  const [unmarkTransfer, unmarkingTransfer] = useMutation(OFFICE_UNMARK_TRANSFER, { onError: fail });
  const transferEnabled = useQuery(OFFICE_TRANSFER_SETTINGS).data?.configuration?.transferEnabled;
  const [assign, assigning] = useMutation(OFFICE_ASSIGN_RIDER, { onCompleted: done, onError: fail });
  const suggestions = useQuery(RIDER_SUGGESTIONS, {
    variables: { orderId: id },
    skip: sheet !== "assign",
    fetchPolicy: "network-only",
  });

  const order = data?.officeOrder;
  if (!order) {
    return (
      <Screen>
        <AppBar title={t("order.title")} onBack={() => router.back()} backLabel={t("common.back")} style={{ paddingHorizontal: space[4] }} />
        {liveOff ? <LiveOffNotice label={t("common.liveOff")} /> : null}
        {loading ? <Loading /> : error ? <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void refetch()} /> : <Empty text={t("order.notFound")} />}
      </Screen>
    );
  }

  const status = order.orderStatus ?? "";
  const cur = t("common.currency");
  const canDispatch = can("dispatch");
  const canHandOver = canDispatch && (!!order.isPickedUp || !!order.ownDelivery) && status === "ACCEPTED";
  const handKey = order.isPickedUp ? "handedOver" : "sentOut";
  const canCancel = canDispatch && !isClosed(status) && status !== "PENDING";
  const { errand, marks, noAnswer, merchantSilent, canMarkReady, scheduled, waiting, ownDelivery, canAssign: assignable, canMarkDelivered } = orderMarks(order);
  const canAssign = canDispatch && assignable;
  const reasonOk = reason.trim().length > 0;
  const orderId = order._id;
  const transferShown = showTransfer(transferEnabled, order);
  const transferMark = canDispatch && canMarkTransfer(transferEnabled, order, isClosed(status));
  const transferUnmark = canDispatch && canUnmarkTransfer(order, isClosed(status));
  const presets = [t("order.reasonOutOfStock"), t("order.reasonClosed"), t("order.reasonCustomer")];

  const confirmAssign = (s: Suggestion) =>
    Alert.alert(t("order.assignConfirm", { name: s.rider.name ?? "" }), undefined, [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("order.assign"), onPress: () => void assign({ variables: { orderId, riderId: s.rider._id } }) },
    ]);

  const Row = ({ title, name, phone, sub, rating, chat, extra }: { title: string; name?: string | null; phone?: string | null; sub?: string | null; rating?: string | null; chat?: boolean; extra?: ReactNode }) => (
    <Card>
      <DText variant="label" color="inkMuted">{title.toUpperCase()}</DText>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], marginTop: space[2] }}>
        <View style={{ flex: 1 }}>
          <DText variant="bodyStrong">{name || t("common.unknown")}</DText>
          {phone ? <DText variant="caption" color="inkMuted">{phone}</DText> : null}
          {rating ? <DText variant="caption" color="inkMuted">{rating}</DText> : null}
          {sub ? <DText variant="caption" color="inkMuted">{sub}</DText> : null}
        </View>
        {chat && order.rider ? <IconButton icon="chat" label={t("order.chat")} onPress={() => router.push({ pathname: "/chat/[riderId]", params: { riderId: order.rider!._id } })} /> : null}
        <IconButton icon="phone" label={t("common.call")} variant="blue" onPress={() => callNumber(phone)} />
      </View>
      {extra}
    </Card>
  );

  return (
    <Screen>
      <AppBar
        title={`${t("orders.numberPrefix")} ${order.orderId ?? ""}`}
        subtitle={fmtDateTime(order.createdAt)}
        onBack={() => router.back()}
        backLabel={t("common.back")}
        style={{ paddingHorizontal: space[4] }}
      />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[6] }}>
        <View style={{ flexDirection: "row", gap: space[2], flexWrap: "wrap" }}>
          <OrderStatusPill status={status} />
          <OfficeRunPill restaurant={order.restaurant} />
          <ErrandPill order={order} />
          <OwnDeliveryPill order={order} />
          {scheduled ? <StatusPill label={`${t("sched.tag")} · ${scheduleWhen(order.scheduledFor, t)}`} tone="blue" /> : null}
          {waiting ? <StatusPill label={t("sched.waiting")} tone="neutral" /> : null}
        </View>
        {ownDelivery ? <DText variant="caption" color="inkMuted">{t("order.ownDeliveryHint")}</DText> : null}
        {order.reason ? <DText variant="caption" color="danger">{order.reason}</DText> : null}
        {marks.length ? (
          <DText variant="caption" color="inkMuted">
            {marks.map((m) => `${t(`order.mark${m.key[0].toUpperCase()}${m.key.slice(1)}`)} ${fmtTime(m.at)}`).join(" · ")}
          </DText>
        ) : null}
        {noAnswer ? (
          <Alarm text={t("order.noAnswerAlert")}>
            <Button label={t("order.callCustomer")} variant="danger" icon="phone" block onPress={() => callNumber(order.user?.phone)} />
            {order.rider ? <Button label={t("order.callCourier")} variant="quiet" icon="phone" block onPress={() => callNumber(order.rider?.phone)} /> : null}
          </Alarm>
        ) : null}
        {merchantSilent ? (
          <Alarm text={t("order.silent")}>
            <Button label={t("order.callMerchant")} variant="danger" icon="phone" block onPress={() => callNumber(order.restaurant?.phone)} />
          </Alarm>
        ) : null}

        <Card>
          <DText variant="label" color="inkMuted">{t(errand ? "errand.title" : "order.items").toUpperCase()}</DText>
          {errand ? <ErrandInfo order={order} /> : null}
          {(order.items ?? []).map((it) => (
            <View key={it._id} style={{ marginTop: space[3] }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space[3] }}>
                <DText variant="bodyStrong" style={{ flex: 1 }}>{`${it.quantity ?? 1} × ${it.title ?? ""}`}</DText>
                <DText variant="body">{formatPrice(itemTotal(it), cur)}</DText>
              </View>
              {it.variation?.title ? <DText variant="caption" color="inkMuted">{it.variation.title}</DText> : null}
              {(it.addons ?? []).flatMap((a) => a.options ?? []).map((o) => (
                <DText key={o._id} variant="caption" color="inkMuted">{`+ ${o.title}`}</DText>
              ))}
              {it.specialInstructions ? <DText variant="caption" color="inkMuted">{it.specialInstructions}</DText> : null}
            </View>
          ))}
          <View style={{ height: 1, backgroundColor: c.line, marginVertical: space[3] }} />
          {([
            ["order.delivery", order.deliveryCharges, 1],
            ["order.tip", order.tipping, 1],
            ["order.tax", order.taxationAmount, 1],
            ["order.discount", order.discountAmount, -1],
          ] as const).filter(([, v]) => !!v).map(([k, v, sign]) => (
            <View key={k} style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <DText color="inkMuted">{t(k)}</DText>
              <DText color="inkMuted">{`${sign < 0 ? "−" : ""}${formatPrice(v ?? 0, cur)}`}</DText>
            </View>
          ))}
          {(order.deliverySubsidy ?? 0) > 0 ? <DText color="inkMuted">{t("order.freeDelivery", { sum: formatPrice(order.deliverySubsidy ?? 0, cur) })}</DText> : null}
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: space[2] }}>
            <DText variant="h3">{t("order.total")}</DText>
            <DText variant="price">{formatPrice(order.orderAmount ?? 0, cur)}</DText>
          </View>
          {errand ? <ErrandCollect order={order} /> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], marginTop: space[2] }}>
            <Icon name="cash" size={18} color={c.inkMuted} />
            <DText variant="caption" color="inkMuted">
              {isTransfer(order)
                ? `${t("order.payTransfer")}${order.transferStatus ? ` · ${t(`order.transfer${order.transferStatus}`, { defaultValue: order.transferStatus })}` : ""}`
                : t("order.cash")}
            </DText>
          </View>
          {transferShown && (transferMark || transferUnmark) ? (
            <View style={{ marginTop: space[3] }}>
              {transferMark ? <Button label={t("order.markTransfer")} variant="secondary" block onPress={() => setSheet("transfer")} /> : null}
              {transferUnmark ? (
                <Button
                  label={t("order.unmarkTransfer")}
                  variant="quiet"
                  block
                  loading={unmarkingTransfer.loading}
                  onPress={() =>
                    Alert.alert(t("order.unmarkTransferConfirm"), undefined, [
                      { text: t("common.cancel"), style: "cancel" },
                      { text: t("order.unmarkTransfer"), onPress: () => void unmarkTransfer({ variables: { orderId } }) },
                    ])
                  }
                />
              ) : null}
            </View>
          ) : null}
        </Card>

        <Row
          title={t("order.customer")}
          name={order.user?.name}
          phone={order.user?.phone}
          sub={[...new Set([order.deliveryAddress?.deliveryAddress, order.deliveryAddress?.details].filter(Boolean))].join(", ")}
          rating={ratingLabel(order.customerRating)}
          extra={
            <>
              {order.deliveryAreaTitle ? <View style={{ flexDirection: "row", marginTop: space[2] }}><StatusPill label={order.deliveryAreaTitle} tone="blue" /></View> : null}
              {order.instructions ? <DText variant="caption" style={{ marginTop: space[2] }}>{`${t("order.instructions")}: ${order.instructions}`}</DText> : null}
            </>
          }
        />
        <Row title={t("order.merchant")} name={order.restaurant?.name} phone={order.restaurant?.phone} sub={order.restaurant?.address} />
        {order.rider ? (
          <Row title={t("order.courier")} name={order.rider.name} phone={order.rider.phone} rating={ratingLabel(order.riderRating)} chat />
        ) : (
          <Card>
            <DText variant="label" color="inkMuted">{t("order.courier").toUpperCase()}</DText>
            <DText color="inkMuted" style={{ marginTop: space[2] }}>{t("order.noCourier")}</DText>
          </Card>
        )}
      </ScrollView>

      {canDispatch && !isClosed(status) ? (
        <View style={{ padding: space[4], paddingBottom: Math.max(insets.bottom, space[4]), gap: space[2], backgroundColor: c.surfaceRaised, borderTopWidth: 1, borderTopColor: c.line }}>
          {status === "PENDING" ? (
            <>
              <Button label={t("order.accept")} variant="primary" size="lg" block onPress={() => setSheet("accept")} />
              <Button label={t("order.reject")} variant="danger" block onPress={() => setSheet("reject")} />
            </>
          ) : null}
          {canHandOver ? (
            <Button
              label={t(`order.${handKey}`)}
              variant="primary"
              size="lg"
              block
              loading={handingOver.loading}
              onPress={() =>
                Alert.alert(t(`order.${handKey}Confirm`), undefined, [
                  { text: t("common.cancel"), style: "cancel" },
                  { text: t(`order.${handKey}`), onPress: () => void handOver({ variables: { orderId } }) },
                ])
              }
            />
          ) : null}
          {canMarkReady ? (
            <Button
              label={t("order.setReady")}
              variant="secondary"
              size="lg"
              block
              loading={markingReady.loading}
              onPress={() =>
                Alert.alert(t("order.setReadyConfirm"), undefined, [
                  { text: t("common.cancel"), style: "cancel" },
                  { text: t("order.setReady"), onPress: () => void markReady({ variables: { orderId } }) },
                ])
              }
            />
          ) : null}
          {canMarkDelivered ? (
            <Button
              label={t("order.markDelivered")}
              variant="primary"
              size="lg"
              block
              loading={markingDelivered.loading}
              onPress={() =>
                Alert.alert(t("order.markDeliveredConfirm"), undefined, [
                  { text: t("common.cancel"), style: "cancel" },
                  { text: t("order.markDelivered"), onPress: () => void markDelivered({ variables: { orderId } }) },
                ])
              }
            />
          ) : null}
          {canAssign ? <Button label={order.rider ? t("order.reassign") : t("order.assign")} variant="primary" size="lg" icon="scooter" block onPress={() => setSheet("assign")} /> : null}
          {canCancel ? <Button label={t("order.cancel")} variant="danger" block onPress={() => setSheet("cancel")} /> : null}
        </View>
      ) : null}

      <Sheet visible={sheet === "accept"} title={t("order.acceptTitle")} onClose={() => setSheet(null)}>
        <ChipRow style={{ flexWrap: "wrap", marginBottom: space[4] }}>
          {ACCEPT_MINUTES.map((m) => (
            <Chip key={m} label={`${m} ${t("common.min")}`} selected={minutes === m} onPress={() => setMinutes(m)} />
          ))}
        </ChipRow>
        <Button label={t("order.acceptConfirm")} variant="primary" size="lg" block loading={accepting.loading} onPress={() => void accept({ variables: { orderId, minutes } })} />
      </Sheet>

      {(["reject", "cancel"] as const).map((kind) => (
        <Sheet key={kind} visible={sheet === kind} title={t(kind === "reject" ? "order.rejectTitle" : "order.cancelTitle")} onClose={() => setSheet(null)}>
          <ChipRow style={{ flexWrap: "wrap", marginBottom: space[3] }}>
            {presets.map((p) => <Chip key={p} label={p} selected={reason === p} onPress={() => setReason(p)} />)}
          </ChipRow>
          <TextField value={reason} onChangeText={setReason} placeholder={t("order.reasonPlaceholder")} multiline style={{ minHeight: 72, textAlignVertical: "top", marginBottom: space[4] }} />
          <Button
            label={t(kind === "reject" ? "order.rejectConfirm" : "order.cancelConfirm")}
            variant="danger"
            size="lg"
            block
            disabled={!reasonOk}
            loading={kind === "reject" ? rejecting.loading : cancelling.loading}
            onPress={() => void (kind === "reject" ? reject : cancel)({ variables: { orderId, reason: reason.trim() } })}
          />
        </Sheet>
      ))}

      <Sheet visible={sheet === "transfer"} title={t("order.markTransferConfirm")} onClose={() => setSheet(null)}>
        <TextField value={transferNote} onChangeText={setTransferNote} placeholder={t("order.transferNote")} style={{ marginBottom: space[4] }} />
        <Button label={t("order.markTransfer")} variant="primary" size="lg" block loading={markingTransfer.loading} onPress={() => void markTransfer({ variables: { orderId, note: transferNote.trim() || undefined } })} />
      </Sheet>

      <Sheet visible={sheet === "assign"} title={t("order.assignTitle")} onClose={() => setSheet(null)}>
        {suggestions.loading && !suggestions.data ? (
          <Loading />
        ) : (suggestions.data?.riderSuggestions ?? []).length === 0 ? (
          <Empty text={suggestions.error ? t("common.error") : t("order.assignEmpty")} />
        ) : (
          <View style={{ gap: space[2] }}>
            {suggestions.data!.riderSuggestions.map((s, i) => (
              <OptionRow
                key={s.rider._id}
                icon="scooter"
                hideControl
                checked={i === 0}
                title={s.rider.name ?? t("common.unknown")}
                sub={[
                  t("order.load", { n: s.activeOrders }),
                  s.distanceKm == null ? t(s.rider.locationUpdatedAt ? "order.distanceStale" : "order.distanceNoLocation") : t("order.distance", { value: formatDistance(s.distanceKm, { m: t("common.m"), km: t("common.km") }) }),
                ].join(" · ")}
                trailing={i === 0 ? t("order.recommended") : undefined}
                onPress={assigning.loading ? undefined : () => confirmAssign(s)}
              />
            ))}
          </View>
        )}
      </Sheet>
    </Screen>
  );
}

export default withCapability("dispatch", OrderScreen);
