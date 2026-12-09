import { useQuery } from "@apollo/client";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, FlatList, RefreshControl, View } from "react-native";

import { OFFICE_COMPLAINTS } from "@/lib/apollo/documents";
import { usePaging } from "@/lib/hooks/useOffice";
import { Empty, ErrorState, Loading, Screen } from "@/lib/ui/common";
import { AppBar, Button, Card, Chip, ChipRow, DText, space, StatusPill, useDastras } from "@/lib/ui/dastras";
import { withCapability } from "@/lib/ui/RequireCapability";
import { fmtWhen } from "@dastras/core";
import { categoryKey, ComplaintFilter, complaintVariables, roleKey } from "@/lib/utils/office-ratings";

const COMPLAINTS_PAGE = 30;

function Complaints() {
  const { t } = useTranslation();
  const { c } = useDastras();
  const [filter, setFilter] = useState<ComplaintFilter>("open");
  const q = useQuery(OFFICE_COMPLAINTS, {
    variables: { ...complaintVariables(filter), limit: COMPLAINTS_PAGE },
    fetchPolicy: "cache-and-network",
  });
  const { data, loading, error, networkStatus } = q;
  const items = data?.officeComplaints ?? [];
  const { loadMore, hasMore, refresh } = usePaging(q, items, "officeComplaints", COMPLAINTS_PAGE, filter);

  return (
    <Screen>
      <AppBar
        title={t("feedback.complaints")}
        style={{ paddingHorizontal: space[4] }}
        actions={<Button label={t("feedback.reviews")} variant="quiet" size="sm" icon="star" onPress={() => router.push("/reviews")} />}
      />
      <View style={{ paddingHorizontal: space[4], paddingBottom: space[2] }}>
        <ChipRow>
          <Chip label={t("feedback.open")} selected={filter === "open"} onPress={() => setFilter("open")} />
          <Chip label={t("feedback.closed")} selected={filter === "closed"} onPress={() => setFilter("closed")} />
        </ChipRow>
      </View>
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void refresh()} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(x) => x._id}
          contentContainerStyle={{ padding: space[4], gap: space[3], flexGrow: 1 }}
          ListEmptyComponent={<Empty text={t("feedback.emptyComplaints")} />}
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.5}
          ListFooterComponent={hasMore ? <ActivityIndicator color={c.blue} style={{ padding: space[3] }} /> : null}
          refreshControl={<RefreshControl refreshing={networkStatus === 4} onRefresh={() => void refresh()} tintColor={c.blue} />}
          renderItem={({ item }) => {
            const from = roleKey(item.author?.role ?? item.authorRole);
            const to = roleKey(item.target?.role ?? item.about);
            return (
              <Card onPress={() => router.push({ pathname: "/complaint/[id]", params: { id: item._id } })}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], flexWrap: "wrap" }}>
                  <StatusPill label={t(`feedback.category.${categoryKey(item.category)}`)} tone="saffron" />
                  {item.orderId ? <DText variant="caption" color="inkMuted">{`${t("orders.numberPrefix")} ${item.orderId}`}</DText> : null}
                </View>
                <DText variant="bodyStrong" style={{ marginTop: space[2] }}>
                  {`${item.author?.name ?? t("common.unknown")}${from ? ` (${t(`feedback.role.${from}`)})` : ""} → ${item.target?.name ?? ""}${to ? ` (${t(`feedback.role.${to}`)})` : ""}`}
                </DText>
                <DText variant="body" numberOfLines={2}>{item.text}</DText>
                <DText variant="caption" color="inkMuted">{fmtWhen(item.createdAt)}</DText>
              </Card>
            );
          }}
        />
      )}
    </Screen>
  );
}

export default withCapability("dispatch", Complaints);
