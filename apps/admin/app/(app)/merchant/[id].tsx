import { useMutation, useQuery } from "@apollo/client";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { OFFICE_MERCHANT, OFFICE_SAVE_MERCHANT, OFFICE_SHOP_TYPES, OFFICE_ZONES } from "@/lib/apollo/documents";
import { alertError, Merchant, numText, parseNumber } from "@/lib/hooks/useMerchants";
import { Empty, ErrorState, Loading, Screen, TextField } from "@/lib/ui/common";
import { AppBar, Button, Card, Chip, ChipRow, DText, SectionHead, space, useDastras } from "@/lib/ui/dastras";
import { Field, PhotoField, Toggle } from "@/lib/ui/form";
import { PinMap } from "@/lib/ui/PinMap";
import { ownFeeValue } from "@/lib/utils/own-delivery";
import { withCapability } from "@/lib/ui/RequireCapability";

const PENJIKENT = { latitude: 39.496, longitude: 67.61 };
const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

type Timing = { startTime: string[]; endTime: string[] };
type Day = { on: boolean; start: string; end: string; extra: Timing[] };
type Hours = Record<string, Day>;

const hhmm = (p?: string[] | null) => (p && p.length >= 2 ? `${p[0].padStart(2, "0")}:${p[1].padStart(2, "0")}` : "");

// Server hours → one editable range per weekday; further ranges of a day are kept as they are.
const toHours = (m: Merchant | null): Hours =>
  Object.fromEntries(
    DAYS.map((d) => {
      const times = (m?.openingTimes?.find((o) => o?.day === d)?.times ?? []).filter((x) => x?.startTime && x?.endTime) as Timing[];
      const first = times[0];
      const on = m ? !!first : true;
      return [d, { on, start: hhmm(first?.startTime) || "09:00", end: hhmm(first?.endTime) || "22:00", extra: times.slice(1) }];
    }),
  );

const fromHours = (h: Hours) =>
  DAYS.map((d) => ({
    day: d,
    times: h[d].on ? [{ startTime: h[d].start.split(":"), endTime: h[d].end.split(":") }, ...h[d].extra.map(({ startTime, endTime }) => ({ startTime, endTime }))] : [],
  }));

const maskTime = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d;
};

function MerchantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const isNew = id === "new";
  const { data, loading, error, refetch } = useQuery(OFFICE_MERCHANT, {
    variables: { id },
    skip: isNew,
    fetchPolicy: "cache-and-network",
  });
  const merchant = isNew ? null : data?.officeMerchant ?? null;

  if (!isNew && !merchant) {
    return (
      <Screen>
        <AppBar title={t("mform.titleEdit")} onBack={() => router.back()} backLabel={t("common.back")} style={{ paddingHorizontal: space[4] }} />
        {loading ? <Loading /> : error ? <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void refetch()} /> : <Empty text={t("merchants.notFound")} />}
      </Screen>
    );
  }
  return <MerchantForm merchant={merchant} />;
}

function MerchantForm({ merchant }: { merchant: Merchant | null }) {
  const { t } = useTranslation();
  const { c } = useDastras();
  const insets = useSafeAreaInsets();
  const types = useQuery(OFFICE_SHOP_TYPES);
  const zones = useQuery(OFFICE_ZONES);

  const [name, setName] = useState(merchant?.name ?? "");
  const [phone, setPhone] = useState(merchant?.phone ?? "");
  const [address, setAddress] = useState(merchant?.address ?? "");
  const [typeId, setTypeId] = useState<string | null>(merchant?.shopType?._id ?? null);
  const [zoneId, setZoneId] = useState<string | null>(merchant?.zone?._id ?? null);
  const { latitude, longitude } = merchant?.location ?? {};
  const hasPin = latitude != null && longitude != null && (latitude !== 0 || longitude !== 0);
  const [pin, setPin] = useState(hasPin ? { latitude, longitude } : PENJIKENT);
  const [hours, setHours] = useState(() => toHours(merchant));
  const [hoursTouched, setHoursTouched] = useState(false);
  const [deliveryTime, setDeliveryTime] = useState(merchant ? String(merchant.deliveryTime) : "30");
  const [minimumOrder, setMinimumOrder] = useState(merchant ? numText(merchant.minimumOrder) : "0");
  const [image, setImage] = useState(merchant?.image ?? null);
  const [logo, setLogo] = useState(merchant?.logo ?? null);
  const [isActive, setIsActive] = useState(merchant?.isActive ?? true);
  const [isAvailable, setIsAvailable] = useState(merchant?.isAvailable ?? true);
  const [ownDelivery, setOwnDelivery] = useState(merchant?.ownDelivery ?? false);
  const [ownFee, setOwnFee] = useState(numText(merchant?.ownDeliveryFee));

  const [save, saving] = useMutation(OFFICE_SAVE_MERCHANT, {
    refetchQueries: ["OfficeMerchants"],
    onCompleted: () => router.back(),
    onError: alertError,
  });

  const setDay = (d: string, patch: Partial<Day>) => {
    setHoursTouched(true);
    setHours((h) => ({ ...h, [d]: { ...h[d], ...patch } }));
  };

  const submit = () => {
    const delivery = parseNumber(deliveryTime);
    const minimum = parseNumber(minimumOrder);
    if (!name.trim()) return Alert.alert(t("mform.nameRequired"));
    if (!address.trim()) return Alert.alert(t("mform.addressRequired"));
    if (delivery == null || minimum == null || delivery < 0 || minimum < 0) return Alert.alert(t("mform.numbersInvalid"));
    const fee = ownFeeValue(ownDelivery, ownFee);
    if (fee === undefined) return Alert.alert(t("mform.numbersInvalid"));
    if (DAYS.some((d) => hours[d].on && !(TIME_RE.test(hours[d].start) && TIME_RE.test(hours[d].end)))) return Alert.alert(t("mform.timeInvalid"));
    void save({
      variables: {
        input: {
          id: merchant?._id,
          name: name.trim(),
          shopTypeId: typeId,
          address: address.trim(),
          latitude: pin.latitude,
          longitude: pin.longitude,
          phone: phone.trim() || null,
          zoneId,
          image,
          logo,
          deliveryTime: Math.round(delivery),
          minimumOrder: minimum,
          isActive,
          isAvailable,
          ownDelivery,
          ownDeliveryFee: fee,
          // Untouched hours of an existing merchant are left as they are.
          openingTimes: !merchant || hoursTouched ? fromHours(hours) : undefined,
        },
      },
    });
  };

  return (
    <Screen>
      <AppBar title={merchant ? t("mform.titleEdit") : t("mform.titleNew")} subtitle={merchant?.name} onBack={() => router.back()} backLabel={t("common.back")} style={{ paddingHorizontal: space[4] }} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[6] }}>
        <Field label={t("mform.type")}>
          <ChipRow style={{ paddingHorizontal: 0 }}>
            {(types.data?.officeShopTypes ?? []).map((s) => (
              <Chip key={s._id} label={s.name ?? ""} selected={typeId === s._id} onPress={() => setTypeId(s._id)} />
            ))}
          </ChipRow>
        </Field>
        <Field label={t("mform.name")}>
          <TextField value={name} onChangeText={setName} />
        </Field>
        <Field label={t("mform.phone")}>
          <TextField value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        </Field>
        <Field label={t("mform.address")}>
          <TextField value={address} onChangeText={setAddress} multiline style={{ minHeight: 64, textAlignVertical: "top" }} />
        </Field>
        <PinMap label={t("mform.pin")} hint={t("mform.pinHint")} pin={pin} onChange={setPin} />
        <Field label={t("mform.zone")}>
          <ChipRow style={{ paddingHorizontal: 0 }}>
            <Chip label={t("mform.zoneByAddress")} selected={zoneId == null} onPress={() => setZoneId(null)} />
            {(zones.data?.officeZones ?? []).map((z) => (
              <Chip key={z._id} label={z.title ?? ""} selected={zoneId === z._id} onPress={() => setZoneId(z._id)} />
            ))}
          </ChipRow>
        </Field>

        <SectionHead title={t("mform.hours")} />
        <Card style={{ gap: space[3] }}>
          {DAYS.map((d) => (
            <View key={d} style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
              <View style={{ width: 56 }}>
                <Chip label={t(`mform.days.${d}`)} selected={hours[d].on} onPress={() => setDay(d, { on: !hours[d].on })} />
              </View>
              {hours[d].on ? (
                <>
                  <TextField style={{ flex: 1, textAlign: "center" }} value={hours[d].start} keyboardType="number-pad" maxLength={5} placeholder="09:00" onChangeText={(v) => setDay(d, { start: maskTime(v) })} />
                  <DText color="inkMuted">–</DText>
                  <TextField style={{ flex: 1, textAlign: "center" }} value={hours[d].end} keyboardType="number-pad" maxLength={5} placeholder="22:00" onChangeText={(v) => setDay(d, { end: maskTime(v) })} />
                </>
              ) : (
                <DText color="inkMuted">{t("mform.dayOff")}</DText>
              )}
            </View>
          ))}
        </Card>

        <View style={{ flexDirection: "row", gap: space[3] }}>
          <View style={{ flex: 1 }}>
            <Field label={t("mform.deliveryTime")}>
              <TextField value={deliveryTime} onChangeText={setDeliveryTime} keyboardType="number-pad" />
            </Field>
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t("mform.minimumOrder")}>
              <TextField value={minimumOrder} onChangeText={setMinimumOrder} keyboardType="decimal-pad" />
            </Field>
          </View>
        </View>

        <PhotoField label={t("mform.photo")} value={image} onChange={setImage} />
        <PhotoField label={t("mform.logo")} value={logo} onChange={setLogo} ratio={1} width={120} />

        <Toggle label={t("mform.isActive")} value={isActive} onChange={setIsActive} />
        <Toggle label={t("mform.isAvailable")} value={isAvailable} onChange={setIsAvailable} />
        <Toggle label={t("mform.ownDelivery")} value={ownDelivery} onChange={setOwnDelivery} />
        {ownDelivery ? (
          <Field label={t("mform.ownDeliveryFee")} hint={t("mform.ownDeliveryFeeHint")}>
            <TextField value={ownFee} onChangeText={setOwnFee} keyboardType="decimal-pad" />
          </Field>
        ) : null}

        {merchant ? (
          <Button label={t("merchants.menu")} icon="menu" block onPress={() => router.push({ pathname: "/menu/[restaurantId]", params: { restaurantId: merchant._id } })} />
        ) : null}
      </ScrollView>
      <View style={{ padding: space[4], paddingBottom: Math.max(insets.bottom, space[4]), backgroundColor: c.surfaceRaised, borderTopWidth: 1, borderTopColor: c.line }}>
        <Button label={t("common.save")} variant="primary" size="lg" block loading={saving.loading} onPress={submit} />
      </View>
    </Screen>
  );
}

export default withCapability("merchants", MerchantScreen);
