// Dastras: menu editing for the merchant (stock, visibility, prices, new items).
import { ADD_CATEGORY, ADD_FOOD, SET_FOOD_STOCK, SET_FOOD_VISIBLE, SET_VARIATION_PRICE } from "@/lib/apollo/mutations/store-menu.mutation";
import { STORE_MENU } from "@/lib/apollo/queries/store-menu.query";
import useStoreRole from "@/lib/hooks/useStoreRole";
import { canUse, roleErrorText } from "@/lib/utils/methods/role-access";
import { Button, Card, Chip, DText, ProductCard, StatusPill, useDastras } from "@/lib/ui/dastras";
import { SwitchButton, TextField } from "@/lib/ui/useable-components";
import { ApolloError, useMutation, useQuery } from "@apollo/client";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { showMessage } from "react-native-flash-message";

interface IVariation {
  _id: string;
  title: string;
  price: number;
}
interface IFood {
  _id: string;
  title: string;
  isActive: boolean;
  isOutOfStock: boolean;
  variations: IVariation[];
}
interface ICategory {
  _id: string;
  title: string;
  foods: IFood[];
}

export default function MenuScreen() {
  const { c } = useDastras();
  const { t } = useTranslation();
  const canEdit = canUse(useStoreRole(), "menuEdit");
  const tabBarHeight = useBottomTabBarHeight();
  const { data, loading, refetch } = useQuery<{ storeMenu: ICategory[] }>(STORE_MENU, {
    fetchPolicy: "cache-and-network",
  });
  const onError = (e: ApolloError) =>
    showMessage({ message: roleErrorText(e.graphQLErrors[0]?.message, t), type: "danger" });
  const refetchMenu = { refetchQueries: [{ query: STORE_MENU }], awaitRefetchQueries: true, onError };
  const [setStock] = useMutation(SET_FOOD_STOCK, { onError });
  const [setVisible] = useMutation(SET_FOOD_VISIBLE, { onError });
  const [setPrice] = useMutation(SET_VARIATION_PRICE, { onError });
  const [addCategory, { loading: addingCategory }] = useMutation(ADD_CATEGORY, refetchMenu);
  const [addFood, { loading: addingFood }] = useMutation(ADD_FOOD, refetchMenu);

  const [prices, setPrices] = useState<Record<string, string>>({});
  const [newCategory, setNewCategory] = useState("");
  const [newFood, setNewFood] = useState({ categoryId: "", title: "", price: "" });

  const categories = data?.storeMenu ?? [];

  const savePrice = (v: IVariation) => {
    const raw = (prices[v._id] ?? "").replace(",", ".").trim();
    if (!raw) return;
    const price = Number(raw);
    if (!(price > 0)) {
      return showMessage({ message: t("Enter a price above 0"), type: "warning" });
    }
    setPrice({ variables: { variationId: v._id, price } }).then((res) => {
      if (!res.data) return;
      setPrices((p) => ({ ...p, [v._id]: "" }));
      showMessage({ message: t("Price saved"), type: "success" });
    });
  };

  const onAddFood = () => {
    const price = Number(newFood.price.replace(",", "."));
    const categoryId = newFood.categoryId || categories[0]?._id;
    if (!categoryId || !newFood.title.trim() || !(price > 0)) {
      return showMessage({ message: t("Enter a name, a category and a price"), type: "warning" });
    }
    addFood({ variables: { categoryId, title: newFood.title.trim(), price } }).then((res) => {
      if (res.data) {
        setNewFood({ categoryId, title: "", price: "" });
        showMessage({ message: t("Item added"), type: "success" });
      }
    });
  };

  const onAddCategory = () => {
    if (!newCategory.trim()) return;
    addCategory({ variables: { title: newCategory.trim() } }).then((res) => {
      if (res.data) setNewCategory("");
    });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.surface }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: tabBarHeight + 24, gap: 16 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => refetch()} />}
      >
        {loading && !data ? <ActivityIndicator color={c.blue} /> : null}

        {categories.map((cat) => (
          <View key={cat._id} style={{ gap: 12 }}>
            <DText variant="h2" accessibilityRole="header">{cat.title}</DText>
            {cat.foods.length === 0 ? <DText color="inkMuted">{t("No items yet")}</DText> : null}
            {cat.foods.map((f) => (
              <Card key={f._id} padded={false} style={{ overflow: "hidden" }}>
                <ProductCard
                  layout="row"
                  title={f.title}
                  price={f.variations[0]?.price ?? 0}
                  meta={f.variations.length > 1 ? f.variations.map((v) => v.title).join(" · ") : undefined}
                  badge={
                    f.isOutOfStock ? <StatusPill label={t("Out of stock")} tone="danger" /> : undefined
                  }
                  style={{ shadowOpacity: 0, elevation: 0, borderRadius: 0 }}
                />
                <View style={{ padding: 16, paddingTop: 4, gap: 4 }}>
                  <View style={styles.row}>
                    <DText variant="bodyStrong" style={{ flex: 1 }}>{t("In stock")}</DText>
                    <SwitchButton
                      value={!f.isOutOfStock}
                      onToggle={(on) => setStock({ variables: { foodId: f._id, outOfStock: !on } })}
                    />
                  </View>
                  {canEdit && (
                  <View style={styles.row}>
                    <DText variant="bodyStrong" style={{ flex: 1 }}>{t("Shown to customers")}</DText>
                    <SwitchButton
                      value={f.isActive}
                      onToggle={(on) => setVisible({ variables: { foodId: f._id, visible: on } })}
                    />
                  </View>
                  )}
                  {canEdit && f.variations.map((v) => (
                    <View key={v._id} style={styles.row}>
                      <DText color="inkMuted" style={{ flex: 1 }} numberOfLines={1}>
                        {v.title}: {v.price.toFixed(2)}
                      </DText>
                      <TextField
                        style={{ width: 104 }}
                        placeholder={t("New price")}
                        keyboardType="decimal-pad"
                        value={prices[v._id] ?? ""}
                        onChangeText={(text) => setPrices((p) => ({ ...p, [v._id]: text }))}
                        onSubmitEditing={() => savePrice(v)}
                        returnKeyType="done"
                      />
                      <Button label={t("Save")} size="sm" variant="secondary" onPress={() => savePrice(v)} />
                    </View>
                  ))}
                </View>
              </Card>
            ))}
          </View>
        ))}

        {canEdit && (<>
        <Card style={{ gap: 12 }}>
          <DText variant="h2">{t("Add an item")}</DText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {categories.map((cat) => (
              <Chip
                key={cat._id}
                label={cat.title}
                selected={(newFood.categoryId || categories[0]?._id) === cat._id}
                onPress={() => setNewFood((s) => ({ ...s, categoryId: cat._id }))}
              />
            ))}
          </ScrollView>
          <TextField placeholder={t("Name")} value={newFood.title}
            onChangeText={(title) => setNewFood((s) => ({ ...s, title }))} />
          <TextField placeholder={t("Price")} keyboardType="decimal-pad" value={newFood.price}
            onChangeText={(price) => setNewFood((s) => ({ ...s, price }))} />
          <Button label={t("Add item")} variant="primary" size="lg" block loading={addingFood} onPress={onAddFood} />
        </Card>

        <Card style={{ gap: 12 }}>
          <DText variant="h2">{t("Add a category")}</DText>
          <TextField placeholder={t("Category name")} value={newCategory} onChangeText={setNewCategory} />
          <Button label={t("Add category")} variant="secondary" size="lg" block loading={addingCategory} onPress={onAddCategory} />
        </Card>
        <DText variant="caption" color="inkMuted">{t("Photos and add-ons are edited by the Dastras office.")}</DText>
        </>)}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44, gap: 8 },
});
