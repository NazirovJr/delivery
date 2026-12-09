import { useQuery } from "@apollo/client";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, FlatList, RefreshControl, View } from "react-native";

import { OFFICE_MERCHANTS } from "@/lib/apollo/documents";
import { usePaging } from "@/lib/hooks/useOffice";
import { Merchant } from "@/lib/hooks/useMerchants";
import { Empty, ErrorState, Loading, Screen } from "@/lib/ui/common";
import { AppBar, Button, Card, DText, IconButton, PhotoSlot, SearchField, space, StatusPill, useDastras } from "@/lib/ui/dastras";
import { callNumber } from "@/lib/utils/call-number";
import { ratingLabel } from "@/lib/utils/office-ratings";
import { withCapability } from "@/lib/ui/RequireCapability";

const MERCHANTS_PAGE = 30;

function Merchants() {
  const { t } = useTranslation();
  const { c } = useDastras();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);
  const q = useQuery(OFFICE_MERCHANTS, {
    variables: { search: query || undefined, limit: MERCHANTS_PAGE },
    fetchPolicy: "cache-and-network",
  });
  const { data, loading, error, networkStatus } = q;
  const merchants = data?.officeMerchants ?? [];
  const { loadMore, hasMore, refresh } = usePaging(q, merchants, "officeMerchants", MERCHANTS_PAGE, query);

  return (
    <Screen>
      <AppBar
        title={t("merchants.title")}
        style={{ paddingHorizontal: space[4] }}
        actions={<Button label={t("merchants.add")} variant="primary" size="sm" icon="plus" onPress={() => router.push({ pathname: "/merchant/[id]", params: { id: "new" } })} />}
      />
      <View style={{ paddingHorizontal: space[4], paddingBottom: space[2] }}>
        <SearchField value={search} onChangeText={setSearch} placeholder={t("merchants.search")} accessibilityLabel={t("merchants.search")} onClear={() => setSearch("")} clearLabel={t("common.clear")} />
      </View>
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void refresh()} />
      ) : (
        <FlatList
          data={merchants}
          keyExtractor={(m) => m._id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: space[4], gap: space[3], flexGrow: 1 }}
          ListEmptyComponent={<Empty text={t("merchants.empty")} />}
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.5}
          ListFooterComponent={hasMore ? <ActivityIndicator color={c.blue} style={{ padding: space[3] }} /> : null}
          refreshControl={<RefreshControl refreshing={networkStatus === 4} onRefresh={() => void refresh()} tintColor={c.blue} />}
          renderItem={({ item }) => <MerchantRow merchant={item} />}
        />
      )}
    </Screen>
  );
}

function MerchantRow({ merchant: m }: { merchant: Merchant }) {
  const { t } = useTranslation();
  return (
    <Card onPress={() => router.push({ pathname: "/menu/[restaurantId]", params: { restaurantId: m._id } })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
        <PhotoSlot uri={m.logo || m.image} ratio={1} icon="bowl" style={{ width: 56 }} />
        <View style={{ flex: 1, gap: 2 }}>
          <DText variant="h3" numberOfLines={1}>{m.name}</DText>
          <DText variant="caption" color="inkMuted" numberOfLines={1}>{[m.shopType?.name, m.address].filter(Boolean).join(" · ")}</DText>
          {ratingLabel(m.courierRating) ? <DText variant="caption" color="inkMuted">{`${t("feedback.courierViewRating")}: ${ratingLabel(m.courierRating)}`}</DText> : null}
          <View style={{ flexDirection: "row", gap: space[2], flexWrap: "wrap", marginTop: space[1] }}>
            <StatusPill label={m.isActive ? t("merchants.visible") : t("merchants.hidden")} tone={m.isActive ? "blue" : "neutral"} />
            <StatusPill label={m.isAvailable ? t("merchants.taking") : t("merchants.paused")} tone={m.isAvailable ? "blue" : "danger"} />
            {m.ownDelivery ? <StatusPill label={t("merchants.ownDelivery")} tone="saffron" /> : null}
          </View>
        </View>
        <View style={{ gap: space[2] }}>
          <IconButton icon="edit" label={t("merchants.edit")} size="sm" onPress={() => router.push({ pathname: "/merchant/[id]", params: { id: m._id } })} />
          <IconButton icon="phone" label={t("common.call")} size="sm" variant="blue" onPress={() => callNumber(m.phone)} />
        </View>
      </View>
      {m.officeRun ? (
        <View style={{ marginTop: space[2], alignSelf: "flex-start" }}>
          <StatusPill label={m.createdByName ? t("orders.officeRunBy", { name: m.createdByName }) : t("orders.officeRun")} tone="saffron" />
        </View>
      ) : null}
    </Card>
  );
}

export default withCapability("merchants", Merchants);
