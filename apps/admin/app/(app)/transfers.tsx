import { ApolloError, useMutation, useQuery } from "@apollo/client";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, FlatList, RefreshControl, View } from "react-native";

import { OFFICE_REVIEW_TRANSFER, OFFICE_TRANSFERS } from "@/lib/apollo/documents";
import type { OfficeTransfersQuery } from "@/lib/gql/graphql";
import type { Strict } from "@/lib/gql/strict";
import { Empty, ErrorState, Loading, Screen, Sheet, TextField } from "@/lib/ui/common";
import { AppBar, Button, Card, Chip, ChipRow, DText, formatPrice, space, StatusPill, useDastras } from "@/lib/ui/dastras";
import { withCapability } from "@/lib/ui/RequireCapability";
import { TRANSFER_FILTERS, TransferFilter } from "@/lib/utils/cash";
import { fmtWhen } from "@dastras/core";

type Transfer = Strict<OfficeTransfersQuery>["officeTransfers"][number];

const PAGE = 100;

function Transfers() {
  const { t } = useTranslation();
  const { c } = useDastras();
  const [filter, setFilter] = useState<TransferFilter>("PENDING");
  const [review, setReview] = useState<{ transfer: Transfer; confirm: boolean } | null>(null);
  const [note, setNote] = useState("");
  const { data, loading, error, refetch, networkStatus } = useQuery(OFFICE_TRANSFERS, {
    variables: { status: filter, limit: PAGE },
    fetchPolicy: "cache-and-network",
  });
  const [send, sending] = useMutation(OFFICE_REVIEW_TRANSFER, {
    refetchQueries: [OFFICE_TRANSFERS],
    onCompleted: () => { setReview(null); setNote(""); },
    onError: (e: ApolloError) => Alert.alert(e.graphQLErrors?.[0]?.message || t("common.error")),
  });
  const items = data?.officeTransfers ?? [];

  return (
    <Screen>
      <AppBar title={t("transfers.title")} onBack={() => router.back()} backLabel={t("common.back")} style={{ paddingHorizontal: space[4] }} />
      <ChipRow style={{ paddingHorizontal: space[4], paddingBottom: space[2] }}>
        {TRANSFER_FILTERS.map((f) => <Chip key={f} label={t(`transfers.${f}`)} selected={filter === f} onPress={() => setFilter(f)} />)}
      </ChipRow>
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void refetch()} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(x) => x._id}
          contentContainerStyle={{ padding: space[4], gap: space[3], flexGrow: 1 }}
          ListEmptyComponent={<Empty text={t("transfers.empty")} />}
          refreshControl={<RefreshControl refreshing={networkStatus === 4} onRefresh={() => void refetch()} tintColor={c.blue} />}
          renderItem={({ item }) => (
            <Card onPress={() => router.push({ pathname: "/order/[id]", params: { id: item.order._id } })}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space[2] }}>
                <DText variant="h3" numberOfLines={1} style={{ flexShrink: 1 }}>{item.order.restaurant?.name ?? t("common.unknown")}</DText>
                <DText variant="price">{formatPrice(item.amount, t("common.currency"))}</DText>
              </View>
              <DText variant="caption" color="inkMuted">{`${t("orders.numberPrefix")} ${item.order.orderId ?? ""} · ${fmtWhen(item.createdAt)}`}</DText>
              {item.riderName ? <DText variant="caption" color="inkMuted">{t("transfers.courier", { name: item.riderName })}</DText> : null}
              {item.note ? <DText variant="caption">{item.note}</DText> : null}
              {item.status === "PENDING" ? (
                <View style={{ flexDirection: "row", gap: space[2], marginTop: space[3] }}>
                  <Button label={t("transfers.confirm")} variant="primary" onPress={() => setReview({ transfer: item, confirm: true })} />
                  <Button label={t("transfers.reject")} variant="danger" onPress={() => setReview({ transfer: item, confirm: false })} />
                </View>
              ) : (
                <View style={{ flexDirection: "row", marginTop: space[2] }}>
                  <StatusPill label={t(`transfers.${item.status}`, { defaultValue: item.status })} tone={item.status === "REJECTED" ? "danger" : "blue"} />
                </View>
              )}
            </Card>
          )}
        />
      )}

      <Sheet visible={!!review} title={t(review?.confirm === false ? "transfers.rejectTitle" : "transfers.confirmTitle")} onClose={() => setReview(null)}>
        <View style={{ gap: space[3] }}>
          <TextField value={note} onChangeText={setNote} placeholder={t("transfers.note")} accessibilityLabel={t("transfers.note")} />
          <Button
            label={t(review?.confirm === false ? "transfers.reject" : "transfers.confirm")}
            variant={review?.confirm === false ? "danger" : "primary"}
            size="lg"
            block
            loading={sending.loading}
            onPress={() => review && void send({ variables: { id: review.transfer._id, confirm: review.confirm, note: note.trim() || undefined } })}
          />
        </View>
      </Sheet>
    </Screen>
  );
}

export default withCapability("dispatch", Transfers);
