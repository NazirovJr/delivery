import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { FlatList, RefreshControl, View } from "react-native";

import { useRiders } from "@/lib/hooks/useOffice";
import { Empty, ErrorState, Loading, Screen } from "@/lib/ui/common";
import { AppBar, Card, DText, space, StatusPill, useDastras } from "@/lib/ui/dastras";
import { fmtWhen } from "@/lib/utils/format";
import { withCapability } from "@/lib/ui/RequireCapability";

function Chats() {
  const { t } = useTranslation();
  const { c } = useDastras();
  const { data, loading, error, refetch, networkStatus } = useRiders();

  // Threads: couriers with at least one message, newest first.
  const threads = (data?.officeRiders ?? [])
    .filter((r) => r.lastMessage)
    .sort((a, b) => (b.lastMessage!.createdAt > a.lastMessage!.createdAt ? 1 : -1));

  return (
    <Screen>
      <AppBar title={t("chats.title")} style={{ paddingHorizontal: space[4] }} />
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void refetch()} />
      ) : (
        <FlatList
          data={threads}
          keyExtractor={(r) => r._id}
          contentContainerStyle={{ padding: space[4], gap: space[3], flexGrow: 1 }}
          ListEmptyComponent={<Empty text={t("chats.empty")} />}
          refreshControl={<RefreshControl refreshing={networkStatus === 4} onRefresh={() => void refetch()} tintColor={c.blue} />}
          renderItem={({ item }) => (
            <Card onPress={() => router.push({ pathname: "/chat/[riderId]", params: { riderId: item._id } })}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space[2] }}>
                    <DText variant="h3" numberOfLines={1} style={{ flexShrink: 1 }}>{item.name ?? t("common.unknown")}</DText>
                    <DText variant="caption" color="inkMuted">{fmtWhen(item.lastMessage!.createdAt)}</DText>
                  </View>
                  <DText variant="body" color="inkMuted" numberOfLines={2}>
                    {`${item.lastMessage!.fromOffice ? t("chats.you") : ""}${item.lastMessage!.message}`}
                  </DText>
                </View>
                {item.unread ? <StatusPill label={String(item.unread)} tone="blue" /> : null}
              </View>
            </Card>
          )}
        />
      )}
    </Screen>
  );
}

export default withCapability("couriers", Chats);
