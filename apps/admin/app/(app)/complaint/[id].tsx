import { ApolloError, useMutation, useQuery } from "@apollo/client";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, ScrollView, View } from "react-native";

import { OFFICE_COMPLAINTS, OFFICE_RESOLVE_COMPLAINT } from "@/lib/apollo/documents";
import { useAuth } from "@/lib/context/auth";
import { Empty, ErrorState, Loading, Screen, TextField } from "@/lib/ui/common";
import { AppBar, Button, Card, DText, space, StatusPill } from "@/lib/ui/dastras";
import { withCapability } from "@/lib/ui/RequireCapability";
import { callNumber } from "@/lib/utils/call-number";
import { categoryKey, roleKey } from "@/lib/utils/office-ratings";
import { fmtDateTime } from "@dastras/core";

// The server has no single-complaint query: the screen finds it in the latest list.
const LIST = { limit: 200 };

function ComplaintScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { can } = useAuth();
  const { data, loading, error, refetch } = useQuery(OFFICE_COMPLAINTS, { variables: LIST, fetchPolicy: "cache-and-network" });
  const [resolution, setResolution] = useState("");
  const [resolve, resolving] = useMutation(OFFICE_RESOLVE_COMPLAINT, {
    refetchQueries: ["OfficeComplaints"],
    onCompleted: () => router.back(),
    onError: (e: ApolloError) => Alert.alert(e.graphQLErrors?.[0]?.message || t("common.error")),
  });

  const item = data?.officeComplaints.find((x) => x._id === id);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  if (!item) {
    return (
      <Screen>
        <AppBar title={t("feedback.complaint")} onBack={back} backLabel={t("common.back")} style={{ paddingHorizontal: space[4] }} />
        {loading ? <Loading /> : error ? <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void refetch()} /> : <Empty text={t("order.notFound")} />}
      </Screen>
    );
  }

  const closed = item.status === "closed";
  const role = (r?: string | null) => { const k = roleKey(r); return k ? t(`feedback.role.${k}`) : ""; };
  const party = (title: string, p: typeof item.author, fallbackRole: string) => (
    <Card>
      <DText variant="label" color="inkMuted">{title.toUpperCase()}</DText>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], marginTop: space[2] }}>
        <View style={{ flex: 1 }}>
          <DText variant="bodyStrong">{p?.name || t("common.unknown")}</DText>
          <DText variant="caption" color="inkMuted">{[role(p?.role ?? fallbackRole), p?.phone].filter(Boolean).join(" · ")}</DText>
        </View>
        {p?.phone ? <Button label={t("common.call")} variant="quiet" size="sm" icon="phone" onPress={() => callNumber(p.phone)} /> : null}
      </View>
    </Card>
  );

  return (
    <Screen>
      <AppBar
        title={t("feedback.complaint")}
        subtitle={fmtDateTime(item.createdAt)}
        onBack={back}
        backLabel={t("common.back")}
        style={{ paddingHorizontal: space[4] }}
      />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[6] }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", gap: space[2], flexWrap: "wrap" }}>
          <StatusPill label={t(`feedback.category.${categoryKey(item.category)}`)} tone="saffron" />
          <StatusPill label={t(closed ? "feedback.statusClosed" : "feedback.statusOpen")} tone={closed ? "neutral" : "danger"} />
        </View>
        <Card>
          <DText variant="body">{item.text}</DText>
          {item.orderPk ? (
            <Button
              label={`${t("feedback.openOrder")} ${item.orderId ?? ""}`}
              variant="quiet"
              size="sm"
              onPress={() => router.push({ pathname: "/order/[id]", params: { id: item.orderPk! } })}
            />
          ) : null}
        </Card>
        {party(t("feedback.from"), item.author, item.authorRole)}
        {party(t("feedback.about"), item.target, item.about)}
        {closed ? (
          <Card>
            <DText variant="label" color="inkMuted">{t("feedback.resolution").toUpperCase()}</DText>
            <DText variant="body" style={{ marginTop: space[2] }}>{item.resolution}</DText>
            <DText variant="caption" color="inkMuted" style={{ marginTop: space[2] }}>
              {item.handledBy
                ? t("feedback.closedBy", { name: item.handledBy, time: fmtDateTime(item.closedAt) })
                : t("feedback.closedAt", { time: fmtDateTime(item.closedAt) })}
            </DText>
          </Card>
        ) : can("dispatch") ? (
          <Card>
            <DText variant="label" color="inkMuted">{t("feedback.resolution").toUpperCase()}</DText>
            <TextField
              value={resolution}
              onChangeText={setResolution}
              placeholder={t("feedback.resolutionPlaceholder")}
              multiline
              style={{ minHeight: 88, textAlignVertical: "top", marginVertical: space[2] }}
            />
            <Button
              label={t("feedback.closeComplaint")}
              variant="primary"
              block
              disabled={!resolution.trim() || resolving.loading}
              onPress={() => void resolve({ variables: { id: item._id, resolution: resolution.trim() } })}
            />
          </Card>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

export default withCapability("dispatch", ComplaintScreen);
