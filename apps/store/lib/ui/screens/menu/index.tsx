// Dastras: menu editing for the merchant (stock, visibility, prices, new items).
import { ADD_CATEGORY, ADD_FOOD, SET_FOOD_STOCK, SET_FOOD_VISIBLE, SET_VARIATION_PRICE } from "@/lib/apollo/mutations/store-menu.mutation";
import { STORE_MENU } from "@/lib/apollo/queries/store-menu.query";
import { useApptheme } from "@/lib/context/theme.context";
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
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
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
  const { appTheme } = useApptheme();
  const { t } = useTranslation();
  const tabBarHeight = useBottomTabBarHeight();
  const { data, loading, refetch } = useQuery<{ storeMenu: ICategory[] }>(STORE_MENU, {
    fetchPolicy: "cache-and-network",
  });
  const onError = (e: ApolloError) =>
    showMessage({ message: e.graphQLErrors[0]?.message ?? t("Something went wrong"), type: "danger" });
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
  const color = { color: appTheme.fontMainColor };
  const muted = { color: appTheme.fontSecondColor };
  const input = [styles.input, { borderColor: appTheme.borderLineColor, color: appTheme.fontMainColor }];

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
    <SafeAreaView style={{ flex: 1, backgroundColor: appTheme.themeBackground }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: tabBarHeight + 24 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => refetch()} />}
      >
        {loading && !data ? <ActivityIndicator color={appTheme.primary} /> : null}

        {categories.map((c) => (
          <View key={c._id} style={styles.section}>
            <Text style={[styles.h2, color]}>{c.title}</Text>
            {c.foods.length === 0 ? <Text style={muted}>{t("No items yet")}</Text> : null}
            {c.foods.map((f) => (
              <View key={f._id} style={[styles.card, { borderColor: appTheme.borderLineColor }]}>
                <Text style={[styles.title, color, !f.isActive && muted]}>{f.title}</Text>
                <View style={styles.row}>
                  <Text style={[styles.label, color]}>{t("In stock")}</Text>
                  <Switch
                    value={!f.isOutOfStock}
                    trackColor={{ true: appTheme.primary }}
                    onValueChange={(on) => setStock({ variables: { foodId: f._id, outOfStock: !on } })}
                  />
                </View>
                <View style={styles.row}>
                  <Text style={[styles.label, color]}>{t("Shown to customers")}</Text>
                  <Switch
                    value={f.isActive}
                    trackColor={{ true: appTheme.primary }}
                    onValueChange={(on) => setVisible({ variables: { foodId: f._id, visible: on } })}
                  />
                </View>
                {f.variations.map((v) => (
                  <View key={v._id} style={styles.row}>
                    <Text style={[styles.label, muted]} numberOfLines={1}>
                      {v.title}: {v.price.toFixed(2)}
                    </Text>
                    <TextInput
                      style={[input, styles.priceInput]}
                      placeholder={t("New price")}
                      placeholderTextColor={appTheme.fontSecondColor}
                      keyboardType="decimal-pad"
                      value={prices[v._id] ?? ""}
                      onChangeText={(text) => setPrices((p) => ({ ...p, [v._id]: text }))}
                      onSubmitEditing={() => savePrice(v)}
                      returnKeyType="done"
                    />
                    <TouchableOpacity onPress={() => savePrice(v)} style={[styles.smallBtn, { backgroundColor: appTheme.primary }]}>
                      <Text style={styles.btnText}>{t("Save")}</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ))}

        <View style={[styles.card, { borderColor: appTheme.borderLineColor }]}>
          <Text style={[styles.h2, color]}>{t("Add an item")}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
            {categories.map((c) => {
              const selected = (newFood.categoryId || categories[0]?._id) === c._id;
              return (
                <TouchableOpacity
                  key={c._id}
                  onPress={() => setNewFood((s) => ({ ...s, categoryId: c._id }))}
                  style={[styles.chip, { borderColor: appTheme.primary, backgroundColor: selected ? appTheme.primary : "transparent" }]}
                >
                  <Text style={selected ? styles.btnText : color}>{c.title}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <TextInput style={input} placeholder={t("Name")} placeholderTextColor={appTheme.fontSecondColor}
            value={newFood.title} onChangeText={(title) => setNewFood((s) => ({ ...s, title }))} />
          <TextInput style={input} placeholder={t("Price")} placeholderTextColor={appTheme.fontSecondColor}
            keyboardType="decimal-pad" value={newFood.price} onChangeText={(price) => setNewFood((s) => ({ ...s, price }))} />
          <TouchableOpacity disabled={addingFood} onPress={onAddFood} style={[styles.btn, { backgroundColor: appTheme.primary }]}>
            <Text style={styles.btnText}>{addingFood ? "…" : t("Add item")}</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.card, { borderColor: appTheme.borderLineColor }]}>
          <Text style={[styles.h2, color]}>{t("Add a category")}</Text>
          <TextInput style={input} placeholder={t("Category name")} placeholderTextColor={appTheme.fontSecondColor}
            value={newCategory} onChangeText={setNewCategory} />
          <TouchableOpacity disabled={addingCategory} onPress={onAddCategory} style={[styles.btn, { backgroundColor: appTheme.primary }]}>
            <Text style={styles.btnText}>{addingCategory ? "…" : t("Add category")}</Text>
          </TouchableOpacity>
        </View>
        <Text style={[muted, { marginTop: 8 }]}>{t("Photos and add-ons are edited by the Dastras office.")}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 16 },
  h2: { fontSize: 18, fontWeight: "700", marginBottom: 8 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 12, marginBottom: 10 },
  title: { fontSize: 16, fontWeight: "600", marginBottom: 6 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: 3, gap: 8 },
  label: { flex: 1, fontSize: 14 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 8, fontSize: 15 },
  priceInput: { width: 100, marginBottom: 0 },
  btn: { borderRadius: 8, paddingVertical: 12, alignItems: "center" },
  smallBtn: { borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
  btnText: { color: "#000", fontWeight: "600" },
  chip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, marginRight: 8 },
});
