import { ApolloError, useMutation, useQuery } from "@apollo/client";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, ScrollView, View } from "react-native";

import { OFFICE_ACCEPT_CASH, OFFICE_RIDER, OFFICE_RIDER_CASH } from "@/lib/apollo/documents";
import { Empty, ErrorState, Loading, Screen, Sheet, TextField } from "@/lib/ui/common";
import { AppBar, Button, Card, DText, formatPrice, space, StatusPill } from "@/lib/ui/dastras";
import { withCapability } from "@/lib/ui/RequireCapability";
import { acceptError, amountText, cashTone, limitReached, parseAmount } from "@/lib/utils/cash";
import { fmtDateTime } from "@dastras/core";

function Stat({ label, value, tone }: { label: string; value: string; tone?: "danger" | "saffron" | "neutral" }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space[3] }}>
      <DText color="inkMuted">{label}</DText>
      <DText variant="bodyStrong" color={tone === "neutral" ? undefined : tone}>{value}</DText>
    </View>
  );
}

function CourierCash() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const cur = t("common.currency");
  const rider = useQuery(OFFICE_RIDER, { variables: { id } }).data?.officeRider;
  const { data, loading, error, refetch } = useQuery(OFFICE_RIDER_CASH, { variables: { riderId: id }, fetchPolicy: "cache-and-network" });
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [accept, accepting] = useMutation(OFFICE_ACCEPT_CASH, {
    refetchQueries: [OFFICE_RIDER_CASH, "OfficeRiders"],
    onCompleted: () => { setOpen(false); setNote(""); },
    onError: (e: ApolloError) => Alert.alert(e.graphQLErrors?.[0]?.message || t("common.error")),
  });

  const cash = data?.officeRiderCash;
  const back = () => router.back();
  if (!cash) {
    return (
      <Screen>
        <AppBar title={t("cash.title")} onBack={back} backLabel={t("common.back")} style={{ paddingHorizontal: space[4] }} />
        {loading ? <Loading /> : error ? <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void refetch()} /> : <Empty text={t("common.error")} />}
      </Screen>
    );
  }

  const held = cash.cashHeld;
  const reached = limitReached(held, cash.cashLimit);
  const err = open ? acceptError(amount, held) : null;
  const openSheet = () => { setAmount(amountText(held)); setOpen(true); };
  const submit = () => {
    const sum = parseAmount(amount);
    if (acceptError(amount, held) || sum == null) return;
    void accept({ variables: { riderId: id, amount: sum, note: note.trim() || undefined } });
  };

  return (
    <Screen>
      <AppBar title={rider?.name ?? t("cash.title")} subtitle={t("cash.title")} onBack={back} backLabel={t("common.back")} style={{ paddingHorizontal: space[4] }} />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3] }}>
        <Card>
          <Stat label={t("cash.held")} value={formatPrice(held, cur)} tone={cashTone(held, cash.cashLimit)} />
          <Stat label={t("cash.today")} value={formatPrice(cash.cashCollectedToday, cur)} />
          <Stat label={t("cash.pending")} value={formatPrice(cash.pendingTransfers, cur)} />
          <Stat label={t("cash.limit")} value={cash.cashLimit == null ? t("cash.noLimit") : formatPrice(cash.cashLimit, cur)} />
          {reached ? <View style={{ flexDirection: "row" }}><StatusPill label={t("cash.limitReached")} tone="danger" /></View> : null}
          <Button label={t("cash.accept")} variant="primary" size="lg" block disabled={held <= 0} onPress={openSheet} />
          {held <= 0 ? <DText variant="caption" color="inkMuted">{t("cash.nothing")}</DText> : null}
        </Card>

        <Card>
          <DText variant="label" color="inkMuted">{t("cash.history").toUpperCase()}</DText>
          {cash.handIns.length === 0 ? <DText color="inkMuted">{t("cash.historyEmpty")}</DText> : null}
          {cash.handIns.map((h) => (
            <View key={h._id} style={{ marginTop: space[2] }}>
              <Stat label={fmtDateTime(h.createdAt)} value={formatPrice(h.amount, cur)} />
              {h.receivedByName || h.note ? (
                <DText variant="caption" color="inkMuted">
                  {[h.receivedByName ? t("cash.receivedBy", { name: h.receivedByName }) : null, h.note].filter(Boolean).join(" · ")}
                </DText>
              ) : null}
            </View>
          ))}
        </Card>

        <Card>
          <DText variant="label" color="inkMuted">{t("cash.recent").toUpperCase()}</DText>
          {cash.recentOrders.length === 0 ? <DText color="inkMuted">{t("cash.recentEmpty")}</DText> : null}
          {cash.recentOrders.map((o) => (
            <View key={o._id} style={{ marginTop: space[2] }}>
              <Stat label={`${t("orders.numberPrefix")} ${o.orderId ?? ""}`} value={formatPrice(o.orderAmount ?? 0, cur)} />
              <DText variant="caption" color="inkMuted">
                {[
                  o.transferStatus ? `${t("order.payTransfer")}: ${t(`order.transfer${o.transferStatus}`, { defaultValue: o.transferStatus })}` : t("order.cash"),
                  o.deliveredAt ? fmtDateTime(o.deliveredAt) : null,
                ].filter(Boolean).join(" · ")}
              </DText>
            </View>
          ))}
        </Card>
      </ScrollView>

      <Sheet visible={open} title={t("cash.acceptTitle")} onClose={() => setOpen(false)}>
        <View style={{ gap: space[3] }}>
          <TextField value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder={t("cash.amount")} accessibilityLabel={t("cash.amount")} />
          {err ? <DText variant="caption" color="danger">{t(`cash.${err}`)}</DText> : null}
          <TextField value={note} onChangeText={setNote} placeholder={t("cash.note")} accessibilityLabel={t("cash.note")} />
          <Button label={t("cash.acceptConfirm")} variant="primary" size="lg" block disabled={!!err} loading={accepting.loading} onPress={submit} />
        </View>
      </Sheet>
    </Screen>
  );
}

export default withCapability("couriers", CourierCash);
