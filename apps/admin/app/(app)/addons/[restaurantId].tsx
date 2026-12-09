import { router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { RefreshControl, ScrollView } from "react-native";

import { idList, useAddons } from "@/lib/hooks/useMerchants";
import { Empty, ErrorState, Loading, Screen } from "@/lib/ui/common";
import { AppBar, Button, Card, DText, space, useDastras } from "@/lib/ui/dastras";
import { withCapability } from "@/lib/ui/RequireCapability";

function AddonsScreen() {
  const { restaurantId } = useLocalSearchParams<{ restaurantId: string }>();
  const { t } = useTranslation();
  const { c } = useDastras();
  const { addons, options } = useAddons(restaurantId);
  const list = addons.data?.officeAddons ?? [];
  const byId = new Map((options.data?.officeOptions ?? []).map((o) => [o._id, o]));
  const open = (id: string) => router.push({ pathname: "/addon/[id]", params: { id, restaurantId } });

  return (
    <Screen>
      <AppBar title={t("addon.title")} onBack={() => router.back()} backLabel={t("common.back")} style={{ paddingHorizontal: space[4] }} />
      {addons.loading && !addons.data ? (
        <Loading />
      ) : addons.error && !addons.data ? (
        <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void addons.refetch()} />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[8], flexGrow: 1 }}
          refreshControl={<RefreshControl refreshing={addons.networkStatus === 4} onRefresh={() => { void addons.refetch(); void options.refetch(); }} tintColor={c.blue} />}
        >
          {list.length === 0 ? <Empty text={t("addon.empty")} /> : null}
          {list.map((a) => (
            <Card key={a._id} onPress={() => open(a._id)}>
              <DText variant="h3">{a.title}</DText>
              <DText variant="caption" color="inkMuted">{t("addon.range", { min: a.quantityMinimum ?? 0, max: a.quantityMaximum ?? 0 })}</DText>
              <DText variant="caption" color="inkMuted" numberOfLines={2} style={{ marginTop: space[1] }}>
                {idList(a.options).map((id) => byId.get(String(id))?.title).filter(Boolean).join(", ")}
              </DText>
            </Card>
          ))}
          <Button label={t("addon.add")} icon="plus" variant="secondary" block onPress={() => open("new")} />
        </ScrollView>
      )}
    </Screen>
  );
}

export default withCapability("merchants", AddonsScreen);
