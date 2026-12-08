import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FlatList, RefreshControl, View } from "react-native";

import { OfficeRider, useRiders } from "@/lib/hooks/useOffice";
import { Empty, ErrorState, Loading, Screen } from "@/lib/ui/common";
import { AppBar, Card, Chip, ChipRow, DText, IconButton, SearchField, space, StatusPill, useDastras } from "@/lib/ui/dastras";
import { callNumber } from "@/lib/utils/call-number";
import { fmtWhen } from "@/lib/utils/format";
import { withCapability } from "@/lib/ui/RequireCapability";

function Couriers() {
  const { t } = useTranslation();
  const { c } = useDastras();
  const [search, setSearch] = useState("");
  const [onlineOnly, setOnlineOnly] = useState(false);
  const { data, loading, error, refetch, networkStatus } = useRiders(search.trim(), onlineOnly);

  // Online first, then by name.
  const riders = [...(data?.officeRiders ?? [])].sort(
    (a, b) => Number(b.available) - Number(a.available) || (a.name ?? "").localeCompare(b.name ?? ""),
  );

  return (
    <Screen>
      <AppBar title={t("riders.title")} style={{ paddingHorizontal: space[4] }} />
      <View style={{ paddingHorizontal: space[4], gap: space[2], paddingBottom: space[2] }}>
        <SearchField value={search} onChangeText={setSearch} placeholder={t("riders.search")} accessibilityLabel={t("riders.search")} onClear={() => setSearch("")} clearLabel={t("common.clear")} />
        <ChipRow>
          <Chip label={t("riders.onlineOnly")} selected={onlineOnly} onPress={() => setOnlineOnly((v) => !v)} />
        </ChipRow>
      </View>
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void refetch()} />
      ) : (
        <FlatList
          data={riders}
          keyExtractor={(r) => r._id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: space[4], gap: space[3], flexGrow: 1 }}
          ListEmptyComponent={<Empty text={t("riders.empty")} />}
          refreshControl={<RefreshControl refreshing={networkStatus === 4} onRefresh={() => void refetch()} tintColor={c.blue} />}
          renderItem={({ item }) => <RiderRow rider={item} />}
        />
      )}
    </Screen>
  );
}

function RiderRow({ rider }: { rider: OfficeRider }) {
  const { t } = useTranslation();
  return (
    <Card onPress={() => router.push({ pathname: "/chat/[riderId]", params: { riderId: rider._id } })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], flexWrap: "wrap" }}>
            <DText variant="h3" numberOfLines={1} style={{ flexShrink: 1 }}>{rider.name ?? t("common.unknown")}</DText>
            <StatusPill
              label={!rider.isActive ? t("riders.inactive") : rider.available ? t("riders.online") : t("riders.offline")}
              tone={!rider.isActive ? "danger" : rider.available ? "blue" : "neutral"}
            />
          </View>
          <DText variant="caption" color="inkMuted">{t("riders.load", { n: rider.activeOrders })}</DText>
          <DText variant="caption" color="inkMuted">
            {rider.locationUpdatedAt ? t("riders.lastSeen", { time: fmtWhen(rider.locationUpdatedAt) }) : t("riders.never")}
          </DText>
        </View>
        {rider.unread ? <StatusPill label={String(rider.unread)} tone="saffron" /> : null}
        <IconButton icon="phone" label={t("common.call")} variant="blue" onPress={() => callNumber(rider.phone)} />
      </View>
    </Card>
  );
}

export default withCapability("couriers", Couriers);
