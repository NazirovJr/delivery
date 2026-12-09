import { ApolloError, useMutation, useQuery } from "@apollo/client";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Alert, FlatList, RefreshControl, View } from "react-native";

import { OFFICE_HIDE_RATING, OFFICE_RATINGS } from "@/lib/apollo/documents";
import { useAuth } from "@/lib/context/auth";
import { usePaging } from "@/lib/hooks/useOffice";
import { Empty, ErrorState, Loading, Screen } from "@/lib/ui/common";
import { AppBar, Button, Card, Chip, ChipRow, DText, space, StatusPill, useDastras } from "@/lib/ui/dastras";
import { withCapability } from "@/lib/ui/RequireCapability";
import { fmtWhen } from "@dastras/core";
import { RatingFilter, ratingVariables, roleKey, starsText } from "@/lib/utils/office-ratings";

const RATINGS_PAGE = 30;
const TARGETS = [
  [null, "feedback.targetAll"],
  ["RIDER", "feedback.targetRider"],
  ["CUSTOMER", "feedback.targetCustomer"],
  ["RESTAURANT", "feedback.targetRestaurant"],
] as const;

function Reviews() {
  const { t } = useTranslation();
  const { c } = useDastras();
  const { can } = useAuth();
  const [filter, setFilter] = useState<RatingFilter>({ target: null, low: false });
  const q = useQuery(OFFICE_RATINGS, {
    variables: { ...ratingVariables(filter), limit: RATINGS_PAGE },
    fetchPolicy: "cache-and-network",
  });
  const { data, loading, error, networkStatus } = q;
  const items = data?.officeRatings ?? [];
  const { loadMore, hasMore, refresh } = usePaging(q, items, "officeRatings", RATINGS_PAGE, `${filter.target}|${filter.low}`);
  const [hide, hiding] = useMutation(OFFICE_HIDE_RATING, {
    onError: (e: ApolloError) => Alert.alert(e.graphQLErrors?.[0]?.message || t("common.error")),
  });
  const canHide = can("dispatch");

  return (
    <Screen>
      <AppBar title={t("feedback.reviews")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/complaints"))} backLabel={t("common.back")} style={{ paddingHorizontal: space[4] }} />
      <View style={{ paddingHorizontal: space[4], gap: space[2], paddingBottom: space[2] }}>
        <ChipRow>
          {TARGETS.map(([target, label]) => (
            <Chip key={label} label={t(label)} selected={filter.target === target} onPress={() => setFilter((f) => ({ ...f, target }))} />
          ))}
        </ChipRow>
        <ChipRow>
          <Chip label={t("feedback.lowOnly")} selected={filter.low} onPress={() => setFilter((f) => ({ ...f, low: !f.low }))} />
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
          ListEmptyComponent={<Empty text={t("feedback.emptyReviews")} />}
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.5}
          ListFooterComponent={hasMore ? <ActivityIndicator color={c.blue} style={{ padding: space[3] }} /> : null}
          refreshControl={<RefreshControl refreshing={networkStatus === 4} onRefresh={() => void refresh()} tintColor={c.blue} />}
          renderItem={({ item }) => {
            const from = roleKey(item.author?.role ?? item.authorRole);
            const to = roleKey(item.subject?.role ?? item.target);
            return (
              <Card style={item.isActive ? undefined : { opacity: 0.6 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], flexWrap: "wrap" }}>
                  <DText variant="h3" color="saffron">{starsText(item.stars)}</DText>
                  {item.isActive ? null : <StatusPill label={t("feedback.hidden")} tone="danger" />}
                </View>
                <DText variant="body">{item.comment || t("feedback.noComment")}</DText>
                <DText variant="caption" color="inkMuted">
                  {`${t("feedback.author")}: ${item.author?.name ?? t("common.unknown")}${from ? ` (${t(`feedback.role.${from}`)})` : ""}`}
                </DText>
                <DText variant="caption" color="inkMuted">
                  {`${t("feedback.subject")}: ${item.subject?.name ?? t("common.unknown")}${to ? ` (${t(`feedback.role.${to}`)})` : ""}`}
                </DText>
                <DText variant="caption" color="inkMuted">
                  {`${t("orders.numberPrefix")} ${item.orderId} · ${fmtWhen(item.createdAt)}`}
                </DText>
                {item.isActive ? null : <DText variant="caption" color="danger">{t("feedback.hiddenNote")}</DText>}
                <View style={{ flexDirection: "row", gap: space[2], marginTop: space[2] }}>
                  <Button label={t("feedback.openOrder")} variant="quiet" size="sm" onPress={() => router.push({ pathname: "/order/[id]", params: { id: item.orderPk } })} />
                  {canHide ? (
                    <Button
                      label={t(item.isActive ? "feedback.hide" : "feedback.restore")}
                      variant={item.isActive ? "danger" : "primary"}
                      size="sm"
                      disabled={hiding.loading}
                      onPress={() => void hide({ variables: { id: item._id, hidden: item.isActive } })}
                    />
                  ) : null}
                </View>
              </Card>
            );
          }}
        />
      )}
    </Screen>
  );
}

export default withCapability("dispatch", Reviews);
