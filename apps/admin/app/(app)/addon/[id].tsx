import { useMutation } from "@apollo/client";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { OFFICE_DELETE_ADDON, OFFICE_SAVE_ADDON } from "@/lib/apollo/documents";
import { Addon, AddonOption, alertError, idList, numText, parseNumber, useAddons } from "@/lib/hooks/useMerchants";
import { Empty, ErrorState, Loading, Screen, TextField } from "@/lib/ui/common";
import { AppBar, Button, Card, DText, SectionHead, space, useDastras } from "@/lib/ui/dastras";
import { Field } from "@/lib/ui/form";
import { withCapability } from "@/lib/ui/RequireCapability";

type OptState = { key: number; id?: string; title: string; description: string; price: string };

function AddonScreen() {
  const { id, restaurantId } = useLocalSearchParams<{ id: string; restaurantId: string }>();
  const { t } = useTranslation();
  const { addons, options } = useAddons(restaurantId);
  const isNew = id === "new";
  const addon = isNew ? null : addons.data?.officeAddons.find((a) => a._id === id) ?? null;
  const ready = !!addons.data && !!options.data;

  if (!ready || (!isNew && !addon)) {
    const failed = addons.error || options.error;
    return (
      <Screen>
        <AppBar title={t("addon.titleEdit")} onBack={() => router.back()} backLabel={t("common.back")} style={{ paddingHorizontal: space[4] }} />
        {failed && !ready ? <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => { void addons.refetch(); void options.refetch(); }} /> : !ready ? <Loading /> : <Empty text={t("addon.notFound")} />}
      </Screen>
    );
  }
  return <AddonForm addon={addon} options={options.data!.officeOptions} restaurantId={restaurantId} />;
}

function AddonForm({ addon, options, restaurantId }: { addon: Addon | null; options: AddonOption[]; restaurantId: string }) {
  const { t } = useTranslation();
  const { c } = useDastras();
  const insets = useSafeAreaInsets();
  const keys = useRef(0);
  const blank = (): OptState => ({ key: keys.current++, title: "", description: "", price: "" });

  const [title, setTitle] = useState(addon?.title ?? "");
  const [description, setDescription] = useState(addon?.description ?? "");
  const [min, setMin] = useState(String(addon?.quantityMinimum ?? 0));
  const [max, setMax] = useState(String(addon?.quantityMaximum ?? 1));
  const [opts, setOpts] = useState<OptState[]>(() => {
    const byId = new Map(options.map((o) => [o._id, o]));
    const own = idList(addon?.options).map((oid) => byId.get(String(oid))).filter((o): o is AddonOption => !!o);
    return own.length ? own.map((o) => ({ key: keys.current++, id: o._id, title: o.title ?? "", description: o.description ?? "", price: numText(o.price) })) : [blank()];
  });

  const refetchQueries = ["OfficeAddons", "OfficeOptions", "OfficeMenu"];
  const [save, saving] = useMutation(OFFICE_SAVE_ADDON, { refetchQueries, onCompleted: () => router.back(), onError: alertError });
  const [remove, removing] = useMutation(OFFICE_DELETE_ADDON, { refetchQueries, onCompleted: () => router.back(), onError: alertError });

  const patch = (key: number, p: Partial<OptState>) => setOpts((os) => os.map((o) => (o.key === key ? { ...o, ...p } : o)));

  const submit = () => {
    if (!title.trim()) return Alert.alert(t("addon.nameRequired"));
    const lo = parseNumber(min);
    const hi = parseNumber(max);
    if (lo == null || hi == null || lo < 0 || hi < lo) return Alert.alert(t("addon.rangeInvalid"));
    const parsed = opts.map((o) => ({ o, price: parseNumber(o.price) }));
    if (parsed.length === 0) return Alert.alert(t("addon.optionsRequired"));
    if (parsed.some((p) => !p.o.title.trim() || p.price == null || p.price < 0)) return Alert.alert(t("addon.optionInvalid"));
    void save({
      variables: {
        input: {
          id: addon?._id,
          restaurantId,
          title: title.trim(),
          description: description.trim() || null,
          quantityMinimum: Math.round(lo),
          quantityMaximum: Math.round(hi),
          options: parsed.map(({ o, price }) => ({ id: o.id, title: o.title.trim(), description: o.description.trim() || null, price: price! })), // price validated above
        },
      },
    });
  };

  const confirmDelete = () =>
    Alert.alert(t("addon.deleteConfirm", { name: addon?.title ?? "" }), undefined, [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("common.delete"), style: "destructive", onPress: () => void remove({ variables: { id: addon!._id } }) },
    ]);

  return (
    <Screen>
      <AppBar title={addon ? t("addon.titleEdit") : t("addon.titleNew")} subtitle={addon?.title ?? undefined} onBack={() => router.back()} backLabel={t("common.back")} style={{ paddingHorizontal: space[4] }} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[6] }}>
        <Field label={t("addon.name")}>
          <TextField value={title} onChangeText={setTitle} />
        </Field>
        <Field label={t("addon.description")}>
          <TextField value={description} onChangeText={setDescription} />
        </Field>
        <View style={{ flexDirection: "row", gap: space[3] }}>
          <View style={{ flex: 1 }}>
            <Field label={t("addon.min")}>
              <TextField value={min} onChangeText={setMin} keyboardType="number-pad" />
            </Field>
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t("addon.max")}>
              <TextField value={max} onChangeText={setMax} keyboardType="number-pad" />
            </Field>
          </View>
        </View>

        <SectionHead title={t("addon.options")} />
        {opts.map((o, i) => (
          <Card key={o.key} style={{ gap: space[3] }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <DText variant="label" color="inkMuted">{`${t("addon.option").toUpperCase()} ${i + 1}`}</DText>
              {opts.length > 1 ? <Button label={t("addon.removeOption")} variant="ghost" size="sm" onPress={() => setOpts((os) => os.filter((x) => x.key !== o.key))} /> : null}
            </View>
            <TextField value={o.title} onChangeText={(x) => patch(o.key, { title: x })} placeholder={t("addon.optionTitle")} />
            <TextField value={o.description} onChangeText={(x) => patch(o.key, { description: x })} placeholder={t("addon.optionDescription")} />
            <TextField value={o.price} onChangeText={(x) => patch(o.key, { price: x })} keyboardType="decimal-pad" placeholder={`${t("addon.optionPrice")}, ${t("common.currency")}`} />
          </Card>
        ))}
        <Button label={t("addon.addOption")} icon="plus" onPress={() => setOpts((os) => [...os, blank()])} />

        {addon ? <Button label={t("addon.delete")} variant="danger" block loading={removing.loading} onPress={confirmDelete} /> : null}
      </ScrollView>
      <View style={{ padding: space[4], paddingBottom: Math.max(insets.bottom, space[4]), backgroundColor: c.surfaceRaised, borderTopWidth: 1, borderTopColor: c.line }}>
        <Button label={t("common.save")} variant="primary" size="lg" block loading={saving.loading} onPress={submit} />
      </View>
    </Screen>
  );
}

export default withCapability("merchants", AddonScreen);
