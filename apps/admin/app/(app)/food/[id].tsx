import { useMutation } from "@apollo/client";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { OFFICE_DELETE_FOOD, OFFICE_SAVE_FOOD } from "@/lib/apollo/documents";
import { alertError, Food, idList, numText, parseNumber, useAddons, useMenu } from "@/lib/hooks/useMerchants";
import { Empty, ErrorState, Loading, Screen, TextField } from "@/lib/ui/common";
import { AppBar, Button, Card, Chip, ChipRow, DText, SectionHead, space, useDastras } from "@/lib/ui/dastras";
import { Field, PhotoField, Toggle } from "@/lib/ui/form";
import { withCapability } from "@/lib/ui/RequireCapability";

type VarState = { key: number; id?: string; title: string; price: string; discounted: string; isOutOfStock: boolean; addonIds: string[] };

function FoodScreen() {
  const { id, restaurantId, categoryId } = useLocalSearchParams<{ id: string; restaurantId: string; categoryId: string }>();
  const { t } = useTranslation();
  const menu = useMenu(restaurantId);
  const isNew = id === "new";
  const food = isNew ? null : menu.data?.officeMenu.flatMap((c) => c.foods ?? []).find((f) => f._id === id) ?? null;

  if (!isNew && !food) {
    return (
      <Screen>
        <AppBar title={t("food.titleEdit")} onBack={() => router.back()} backLabel={t("common.back")} style={{ paddingHorizontal: space[4] }} />
        {menu.loading ? <Loading /> : menu.error ? <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void menu.refetch()} /> : <Empty text={t("food.notFound")} />}
      </Screen>
    );
  }
  return <FoodForm food={food} restaurantId={restaurantId} categoryId={categoryId} />;
}

function FoodForm({ food, restaurantId, categoryId }: { food: Food | null; restaurantId: string; categoryId: string }) {
  const { t } = useTranslation();
  const { c } = useDastras();
  const insets = useSafeAreaInsets();
  const { addons } = useAddons(restaurantId);
  const keys = useRef(0);
  const blank = (): VarState => ({ key: keys.current++, title: "", price: "", discounted: "", isOutOfStock: false, addonIds: [] });

  const [title, setTitle] = useState(food?.title ?? "");
  const [description, setDescription] = useState(food?.description ?? "");
  const [image, setImage] = useState(food?.image ?? null);
  const [isActive, setIsActive] = useState(food?.isActive ?? true);
  const [isOutOfStock, setIsOutOfStock] = useState(food?.isOutOfStock ?? false);
  const [variations, setVariations] = useState<VarState[]>(() =>
    food?.variations?.length
      ? food.variations.map((v) => ({
          key: keys.current++,
          id: v._id,
          title: v.title ?? "",
          price: numText(v.price),
          discounted: v.discounted ? numText(v.discounted) : "",
          isOutOfStock: !!v.isOutOfStock,
          addonIds: idList(v.addons),
        }))
      : [{ ...blank(), title: t("food.defaultVariation") }],
  );

  const [save, saving] = useMutation(OFFICE_SAVE_FOOD, { refetchQueries: ["OfficeMenu"], onCompleted: () => router.back(), onError: alertError });
  const [remove, removing] = useMutation(OFFICE_DELETE_FOOD, { refetchQueries: ["OfficeMenu"], onCompleted: () => router.back(), onError: alertError });

  const patch = (key: number, p: Partial<VarState>) => setVariations((vs) => vs.map((v) => (v.key === key ? { ...v, ...p } : v)));
  const toggleAddon = (v: VarState, addonId: string) =>
    patch(v.key, { addonIds: v.addonIds.includes(addonId) ? v.addonIds.filter((a) => a !== addonId) : [...v.addonIds, addonId] });

  const submit = () => {
    if (!title.trim()) return Alert.alert(t("food.nameRequired"));
    if (variations.length === 0) return Alert.alert(t("food.needVariation"));
    const parsed = variations.map((v) => ({ v, price: parseNumber(v.price), discounted: v.discounted.trim() ? parseNumber(v.discounted) : 0 }));
    if (parsed.some((p) => p.price == null || p.price < 0 || p.discounted == null || p.discounted < 0 || !p.v.title.trim()))
      return Alert.alert(t("food.variationInvalid"));
    void save({
      variables: {
        input: {
          id: food?._id,
          restaurantId,
          categoryId,
          title: title.trim(),
          description: description.trim() || null,
          image,
          isActive,
          isOutOfStock,
          variations: parsed.map(({ v, price, discounted }) => ({
            id: v.id,
            title: v.title.trim(),
            price: price!, // validated above
            discounted: discounted || null,
            isOutOfStock: v.isOutOfStock,
            addonIds: v.addonIds,
          })),
        },
      },
    });
  };

  const confirmDelete = () =>
    Alert.alert(t("food.deleteConfirm", { name: food?.title ?? "" }), undefined, [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("common.delete"), style: "destructive", onPress: () => void remove({ variables: { id: food!._id } }) },
    ]);

  return (
    <Screen>
      <AppBar title={food ? t("food.titleEdit") : t("food.titleNew")} subtitle={food?.title ?? undefined} onBack={() => router.back()} backLabel={t("common.back")} style={{ paddingHorizontal: space[4] }} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[6] }}>
        <Field label={t("food.name")}>
          <TextField value={title} onChangeText={setTitle} />
        </Field>
        <Field label={t("food.description")}>
          <TextField value={description} onChangeText={setDescription} multiline style={{ minHeight: 72, textAlignVertical: "top" }} />
        </Field>
        <PhotoField label={t("food.photo")} value={image} onChange={setImage} ratio={4 / 3} />
        <Toggle label={t("food.visible")} value={isActive} onChange={setIsActive} />
        <Toggle label={t("food.outOfStock")} value={isOutOfStock} onChange={setIsOutOfStock} />

        <SectionHead title={t("food.variations")} />
        {variations.map((v, i) => (
          <Card key={v.key} style={{ gap: space[3] }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <DText variant="label" color="inkMuted">{`${t("food.variation").toUpperCase()} ${i + 1}`}</DText>
              {variations.length > 1 ? <Button label={t("food.removeVariation")} variant="ghost" size="sm" onPress={() => setVariations((vs) => vs.filter((x) => x.key !== v.key))} /> : null}
            </View>
            <TextField value={v.title} onChangeText={(x) => patch(v.key, { title: x })} placeholder={t("food.variationTitle")} />
            <View style={{ flexDirection: "row", gap: space[3] }}>
              <View style={{ flex: 1 }}>
                <Field label={t("food.price")}>
                  <TextField value={v.price} onChangeText={(x) => patch(v.key, { price: x })} keyboardType="decimal-pad" />
                </Field>
              </View>
              <View style={{ flex: 1 }}>
                <Field label={t("food.discounted")}>
                  <TextField value={v.discounted} onChangeText={(x) => patch(v.key, { discounted: x })} keyboardType="decimal-pad" />
                </Field>
              </View>
            </View>
            <Toggle label={t("food.outOfStock")} value={v.isOutOfStock} onChange={(x) => patch(v.key, { isOutOfStock: x })} />
            <Field label={t("food.addonGroups")} hint={(addons.data?.officeAddons ?? []).length ? undefined : t("food.noAddons")}>
              <ChipRow style={{ paddingHorizontal: 0, flexWrap: "wrap" }}>
                {(addons.data?.officeAddons ?? []).map((a) => (
                  <Chip key={a._id} label={a.title ?? ""} selected={v.addonIds.includes(a._id)} onPress={() => toggleAddon(v, a._id)} />
                ))}
              </ChipRow>
            </Field>
          </Card>
        ))}
        <Button label={t("food.addVariation")} icon="plus" onPress={() => setVariations((vs) => [...vs, blank()])} />

        {food ? <Button label={t("food.delete")} variant="danger" block loading={removing.loading} onPress={confirmDelete} /> : null}
      </ScrollView>
      <View style={{ padding: space[4], paddingBottom: Math.max(insets.bottom, space[4]), backgroundColor: c.surfaceRaised, borderTopWidth: 1, borderTopColor: c.line }}>
        <Button label={t("common.save")} variant="primary" size="lg" block loading={saving.loading} onPress={submit} />
      </View>
    </Screen>
  );
}

export default withCapability("merchants", FoodScreen);
