import { fmtDateTime } from "@dastras/core";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshControl, ScrollView, View } from "react-native";

import { useRiderCash } from "@/lib/hooks/useRiderCash";
import { Card, DText, StatusPill, formatPrice, radius, space, useDastras } from "@/lib/ui/dastras";
import { cashLimitShare, cashLimitState, paymentLabel, transferPill } from "@/lib/utils/cash";

export function CashLimitBar({ held, limit }: { held: number; limit: number }) {
  const { c } = useDastras();
  const state = cashLimitState(held, limit);
  const share = Math.min(1, cashLimitShare(held, limit) ?? 0);
  const fill = state === "blocked" ? c.danger : state === "warning" ? c.saffron : c.blue;
  return (
    <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: c.surfaceSunken, overflow: "hidden" }}>
      <View style={{ width: `${Math.round(share * 100)}%`, height: "100%", backgroundColor: fill }} />
    </View>
  );
}

export default function CashMain() {
  const { c } = useDastras();
  const { t } = useTranslation();
  const { cash, error, refetch } = useRiderCash();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refetch();
    } catch {
      // the error state below shows it
    } finally {
      setRefreshing(false);
    }
  };

  const held = cash?.cashHeld ?? 0;
  const limit = cash?.cashLimit ?? null;
  const state = cashLimitState(held, limit);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.surface }}
      contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[6] }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.blue]} tintColor={c.blue} />
      }
    >
      {!cash && !!error && <DText color="danger">{t("Could not load the cash data")}</DText>}

      <Card style={{ gap: space[1] }}>
        <DText variant="label" color="inkMuted">
          {t("Hand in to the office")}
        </DText>
        <DText variant="h1">{formatPrice(held)}</DText>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: space[2] }}>
          <View>
            <DText variant="caption" color="inkMuted">
              {t("Collected today")}
            </DText>
            <DText variant="bodyStrong">{formatPrice(cash?.cashCollectedToday ?? 0)}</DText>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <DText variant="caption" color="inkMuted">
              {t("Transfers being checked")}
            </DText>
            <DText variant="bodyStrong">{formatPrice(cash?.pendingTransfers ?? 0)}</DText>
          </View>
        </View>
      </Card>

      {limit != null && (
        <Card style={{ gap: space[2] }}>
          <DText variant="bodyStrong">{t("Cash limit: {{limit}}", { limit: formatPrice(limit) })}</DText>
          <CashLimitBar held={held} limit={limit} />
          {state === "warning" && <DText color="inkMuted">{t("Cash limit is almost reached")}</DText>}
          {state === "blocked" && (
            <DText variant="bodyStrong" color="danger">
              {t("Hand in cash to the office to take new orders")}
            </DText>
          )}
        </Card>
      )}

      <DText variant="h3" style={{ marginTop: space[2] }}>
        {t("Hand-in history")}
      </DText>
      {cash?.handIns.length ? (
        cash.handIns.map((h) => (
          <Card key={h._id} style={{ flexDirection: "row", justifyContent: "space-between", gap: space[3] }}>
            <View style={{ flex: 1 }}>
              <DText variant="caption" color="inkMuted">
                {fmtDateTime(h.createdAt)}
              </DText>
              {!!h.receivedByName && (
                <DText variant="caption">{t("Received by {{name}}", { name: h.receivedByName })}</DText>
              )}
              {!!h.note && (
                <DText variant="caption" color="inkMuted">
                  {h.note}
                </DText>
              )}
            </View>
            <DText variant="price">{formatPrice(h.amount)}</DText>
          </Card>
        ))
      ) : (
        <DText color="inkMuted">{t("No hand-ins yet")}</DText>
      )}

      <DText variant="h3" style={{ marginTop: space[2] }}>
        {t("Last delivered orders")}
      </DText>
      {cash?.recentOrders.length ? (
        cash.recentOrders.map((o) => {
          const pill = transferPill(o);
          return (
            <Card key={o._id} style={{ gap: space[2] }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space[3] }}>
                <View style={{ flex: 1 }}>
                  <DText variant="bodyStrong" numberOfLines={1}>
                    {o.restaurant?.name ?? "-"}
                  </DText>
                  <DText variant="caption" color="inkMuted">
                    {t("Order ID")}
                    {o.orderId} · {fmtDateTime(o.deliveredAt)}
                  </DText>
                </View>
                <DText variant="price">{formatPrice(o.orderAmount ?? 0)}</DText>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
                <StatusPill label={t(paymentLabel(o))} />
                {pill && <StatusPill label={t(pill.label)} tone={pill.tone} />}
              </View>
            </Card>
          );
        })
      ) : (
        <DText color="inkMuted">{t("No delivered orders yet")}</DText>
      )}
    </ScrollView>
  );
}
