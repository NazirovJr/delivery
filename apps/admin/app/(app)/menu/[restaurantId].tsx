import { useMutation, useQuery } from "@apollo/client";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, RefreshControl, SectionList, View } from "react-native";

import { OFFICE_DELETE_CATEGORY, OFFICE_MERCHANT, OFFICE_SAVE_CATEGORY } from "@/lib/apollo/documents";
import { alertError, Category, Food, Merchant, useMenu } from "@/lib/hooks/useMerchants";
import { Empty, ErrorState, Loading, Screen, Sheet, TextField } from "@/lib/ui/common";
import { AppBar, Button, Card, DText, formatPrice, IconButton, PhotoSlot, Press, space, StatusPill, useDastras } from "@/lib/ui/dastras";
import { withCapability } from "@/lib/ui/RequireCapability";

// Lowest price among the variations, as the customer sees it.
const fromPrice = (f: Food) => {
  const prices = (f.variations ?? []).map((v) => v.discounted || v.price || 0);
  return prices.length ? Math.min(...prices) : 0;
};

function MenuScreen() {
  const { restaurantId } = useLocalSearchParams<{ restaurantId: string }>();
  const { t } = useTranslation();
  const { c } = useDastras();
  const merchant = useQuery(OFFICE_MERCHANT, { variables: { id: restaurantId } });
  const { data, loading, error, refetch, networkStatus } = useMenu(restaurantId);
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [title, setTitle] = useState("");

  const [saveCategory, saving] = useMutation(OFFICE_SAVE_CATEGORY, {
    refetchQueries: ["OfficeMenu"],
    onCompleted: () => setEditing(null),
    onError: alertError,
  });
  const [deleteCategory] = useMutation(OFFICE_DELETE_CATEGORY, { refetchQueries: ["OfficeMenu"], onError: alertError });

  const openSheet = (cat: Category | "new") => {
    setTitle(cat === "new" ? "" : cat.title ?? "");
    setEditing(cat);
  };
  const confirmDelete = (cat: Category) =>
    Alert.alert(t("menu.deleteCategoryConfirm", { name: cat.title ?? "" }), undefined, [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("common.delete"), style: "destructive", onPress: () => void deleteCategory({ variables: { id: cat._id } }) },
    ]);
  const openFood = (id: string, categoryId: string) =>
    router.push({ pathname: "/food/[id]", params: { id, restaurantId, categoryId } });

  const sections = (data?.officeMenu ?? []).map((cat) => ({ cat, data: cat.foods ?? [] }));
  return (
    <Screen>
      <AppBar
        title={t("menu.title")}
        subtitle={merchant.data?.officeMerchant?.name}
        onBack={() => router.back()}
        backLabel={t("common.back")}
        style={{ paddingHorizontal: space[4] }}
        actions={<IconButton icon="tag" label={t("menu.addons")} onPress={() => router.push({ pathname: "/addons/[restaurantId]", params: { restaurantId } })} />}
      />
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void refetch()} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(f) => f._id}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ padding: space[4], paddingBottom: space[8], flexGrow: 1 }}
          refreshControl={<RefreshControl refreshing={networkStatus === 4} onRefresh={() => void refetch()} tintColor={c.blue} />}
          ListEmptyComponent={<Empty text={t("menu.emptyCategories")} />}
          ListFooterComponent={<Button label={t("menu.addCategory")} icon="plus" variant="secondary" block onPress={() => openSheet("new")} />}
          renderSectionHeader={({ section: { cat } }) => (
            <Card style={{ marginTop: space[3], borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
                <DText variant="h3" style={{ flex: 1 }} numberOfLines={2}>{cat.title}</DText>
                <IconButton icon="edit" label={t("menu.renameCategory")} size="sm" onPress={() => openSheet(cat)} />
                <IconButton icon="close" label={t("menu.deleteCategory")} size="sm" onPress={() => confirmDelete(cat)} />
              </View>
            </Card>
          )}
          renderItem={({ item: f, section: { cat } }) => (
            <Card style={{ borderRadius: 0 }}>
              <Press accessibilityRole="button" onPress={() => openFood(f._id, cat._id)} pressedStyle={{ opacity: 0.85 }} style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
                <PhotoSlot uri={f.image} ratio={1} icon="bowl" style={{ width: 56 }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <DText variant="bodyStrong" numberOfLines={2}>{f.title}</DText>
                  <DText variant="price">{formatPrice(fromPrice(f), t("common.currency"))}</DText>
                  {f.isActive === false || f.isOutOfStock ? (
                    <View style={{ flexDirection: "row", gap: space[2], flexWrap: "wrap" }}>
                      {f.isActive === false ? <StatusPill label={t("menu.hidden")} tone="neutral" /> : null}
                      {f.isOutOfStock ? <StatusPill label={t("menu.outOfStock")} tone="danger" /> : null}
                    </View>
                  ) : null}
                </View>
              </Press>
            </Card>
          )}
          renderSectionFooter={({ section: { cat, data: foods } }) => (
            <Card style={{ gap: space[2], borderTopLeftRadius: 0, borderTopRightRadius: 0, marginBottom: space[3] }}>
              {foods.length === 0 ? <DText variant="caption" color="inkMuted">{t("menu.emptyFoods")}</DText> : null}
              <Button label={t("menu.addFood")} icon="plus" variant="ghost" onPress={() => openFood("new", cat._id)} />
            </Card>
          )}
        />
      )}

      <Sheet visible={editing !== null} title={editing === "new" ? t("menu.addCategory") : t("menu.renameCategory")} onClose={() => setEditing(null)}>
        <TextField value={title} onChangeText={setTitle} placeholder={t("menu.categoryTitle")} autoFocus style={{ marginBottom: space[4] }} />
        <Button
          label={t("common.save")}
          variant="primary"
          size="lg"
          block
          disabled={!title.trim()}
          loading={saving.loading}
          onPress={() => void saveCategory({ variables: { restaurantId, id: editing && editing !== "new" ? editing._id : undefined, title: title.trim() } })}
        />
      </Sheet>
    </Screen>
  );
}

export default withCapability("merchants", MenuScreen);
