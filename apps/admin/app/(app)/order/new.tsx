import { ApolloError, useLazyQuery, useMutation, useQuery } from "@apollo/client";
import { fmtTime, fmtWhen } from "@dastras/core";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DELIVERY_QUOTE, ERRAND_QUOTE, OFFICE_CREATE_ERRAND, OFFICE_CREATE_ORDER, OFFICE_CUSTOMER_LOOKUP, OFFICE_ERRAND_SETTINGS, OFFICE_MERCHANTS } from "@/lib/apollo/documents";
import { Food, useAddons, useMenu } from "@/lib/hooks/useMerchants";
import { Empty, ErrorState, Loading, Screen, TextField } from "@/lib/ui/common";
import { AppBar, Button, Card, Chip, ChipRow, DText, formatPrice, OptionRow, QuantityStepper, SearchField, SectionHead, space, StatusPill, useDastras } from "@/lib/ui/dastras";
import { Field, Toggle } from "@/lib/ui/form";
import { ErrandFields, type ErrandValues } from "@/lib/ui/order-errand";
import { ItemSheet } from "@/lib/ui/order-item-sheet";
import { PinMap } from "@/lib/ui/PinMap";
import { withCapability } from "@/lib/ui/RequireCapability";
import { buildErrandInput, errandIssues, hasRecipient, parseAmount, type ErrandForm, type OrderMode } from "@/lib/utils/new-errand";
import {
  addToCart,
  buildAddress,
  buildOrderInput,
  cartTotal,
  CartLine,
  formIssues,
  lineTotal,
  newIdempotencyKey,
  normalizePhone,
  PHONE_PREFIX,
  Hours,
  Point,
  chosenRun,
  payable,
  quoteFee,
  quoteIsFree,
  quoteRuns,
  runsOnly,
  scheduleDays,
  scheduledAt,
  setQuantity,
} from "@/lib/utils/new-order";
import { scheduleDay, scheduleWhen } from "@/lib/utils/order-marks";

const PENJIKENT: Point = { latitude: 39.496, longitude: 67.61 };
const MERCHANTS_LIMIT = 30;

const serverMessage = (e: ApolloError, fallback: string) => e.graphQLErrors?.[0]?.message || (e.networkError ? fallback : e.message);

type Customer = { phone: string; name: string | null; ordersCount: number; found: boolean };

function NewOrder() {
  const { t } = useTranslation();
  const { c } = useDastras();
  const insets = useSafeAreaInsets();

  const [phone, setPhone] = useState(PHONE_PREFIX);
  const [name, setName] = useState("");
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [lookupFailed, setLookupFailed] = useState(false);
  const [lookup, lookupState] = useLazyQuery(OFFICE_CUSTOMER_LOOKUP, { fetchPolicy: "network-only" });
  const found = customer?.found && customer.phone === normalizePhone(phone);
  const saved = found ? lookupState.data?.officeCustomerLookup : undefined;

  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [merchantPin, setMerchantPin] = useState<Point>(PENJIKENT);
  const [merchantName, setMerchantName] = useState("");
  const [merchantOwn, setMerchantOwn] = useState(false);
  const [hours, setHours] = useState<Hours>(null);
  const [scheduled, setScheduled] = useState(false);
  const [slot, setSlot] = useState<number | null>(null);
  const [dayStart, setDayStart] = useState<number | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);

  const [pickup, setPickup] = useState(false);
  const [address, setAddress] = useState("");
  const [details, setDetails] = useState("");
  const [pin, setPin] = useState<Point | null>(null);
  const [focusKey, setFocusKey] = useState(0);
  const [otherRecipient, setOtherRecipient] = useState(false);
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState(PHONE_PREFIX);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");

  const settings = useQuery(OFFICE_ERRAND_SETTINGS).data?.configuration;
  const errandEnabled = !!settings?.errandEnabled;
  const [mode, setMode] = useState<OrderMode>("FOOD");
  const errandMode = errandEnabled && mode !== "FOOD";
  const [errandValues, setErrandValues] = useState<ErrandValues>({ details: "", pickupAddress: "", pickupPin: null, budget: "", payer: null });

  const attempt = useRef({ fingerprint: "", key: newIdempotencyKey() });
  const [create, creating] = useMutation(OFFICE_CREATE_ORDER, { refetchQueries: ["OfficeOrders"] });
  const [createErrand, creatingErrand] = useMutation(OFFICE_CREATE_ERRAND, { refetchQueries: ["OfficeOrders"] });

  const quoteQuery = useQuery(DELIVERY_QUOTE, {
    skip: errandMode || !restaurantId || pickup || !pin,
    variables: { restaurant: restaurantId ?? "", latitude: pin?.latitude ?? 0, longitude: pin?.longitude ?? 0, itemsTotal: cartTotal(cart) },
    fetchPolicy: "network-only",
  });
  const parcelNoPickup = mode === "PARCEL" && !errandValues.pickupPin;
  const errandQuery = useQuery(ERRAND_QUOTE, {
    skip: !errandMode || !pin || parcelNoPickup,
    variables: {
      kind: mode,
      latitude: pin?.latitude ?? 0,
      longitude: pin?.longitude ?? 0,
      pickupLatitude: mode === "PARCEL" ? errandValues.pickupPin?.latitude : undefined,
      pickupLongitude: mode === "PARCEL" ? errandValues.pickupPin?.longitude : undefined,
    },
    fetchPolicy: "network-only",
  });
  const quote = errandMode ? (pin && !parcelNoPickup ? errandQuery.data?.errandQuote ?? null : null) : pickup || !pin ? null : quoteQuery.data?.deliveryQuote ?? null;
  const form = { phone, name, customerFound: !!found, restaurantId, cart, pickup, address, pin, otherRecipient, recipientName, recipientPhone, scheduled, slot };
  const errandForm: ErrandForm = { ...form, ...errandValues, kind: mode === "PARCEL" ? "PARCEL" : "SHOPPING" };
  const issues: string[] = errandMode ? errandIssues(errandForm, quote, settings?.errandMaxPurchase) : formIssues(form, quote);
  const recipientShown = errandMode ? hasRecipient(errandForm) : otherRecipient;
  const switchMode = (next: OrderMode) => {
    setMode(next);
    setPickup(false);
    setSlot(null);
    setError("");
  };
  const runs = quoteRuns(form, quote);
  const run = chosenRun(runs, slot);

  const find = async () => {
    const normalized = normalizePhone(phone);
    if (!normalized) return;
    setLookupFailed(false);
    const { data, error: e } = await lookup({ variables: { phone: normalized } });
    const res = data?.officeCustomerLookup;
    if (e || !res) return setLookupFailed(true);
    setCustomer({ phone: normalized, name: res.user?.name ?? null, ordersCount: res.ordersCount, found: !!res.user });
    if (res.user?.name) setName(res.user.name);
  };

  const applySaved = (a: { deliveryAddress?: string | null; details?: string | null; latitude?: number | null; longitude?: number | null }) => {
    setPickup(false);
    setAddress(a.deliveryAddress ?? "");
    setDetails(a.details ?? "");
    if (a.latitude != null && a.longitude != null) {
      setPin({ latitude: a.latitude, longitude: a.longitude });
      setFocusKey((k) => k + 1);
    }
  };

  const pickMerchant = (id: string, label: string, point: Point, openingTimes: Hours, own: boolean) => {
    const apply = () => {
      setRestaurantId(id);
      setMerchantName(label);
      setMerchantOwn(own);
      setMerchantPin(point);
      setHours(openingTimes);
      setSlot(null);
      setCart([]);
    };
    if (id === restaurantId) return;
    if (!cart.length) return apply();
    Alert.alert(t("neworder.changeMerchant"), undefined, [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("neworder.change"), style: "destructive", onPress: apply },
    ]);
  };

  const submit = async () => {
    if (issues.length || (!errandMode && !restaurantId)) return;
    const errandInput = errandMode ? buildErrandInput(errandForm, details, comment, quote) : null;
    const foodInput = errandMode ? null : {
      phone: normalizePhone(phone)!,
      name: name.trim() || undefined,
      restaurantId: restaurantId!,
      orderInput: buildOrderInput(cart),
      address: buildAddress({ pickup, address, pin }, details, merchantPin),
      isPickedUp: pickup,
      instructions: comment.trim() || undefined,
      scheduledFor: scheduledAt(form, quote) != null ? new Date(scheduledAt(form, quote)!).toISOString() : undefined,
      recipient: otherRecipient ? { name: recipientName.trim() || undefined, phone: normalizePhone(recipientPhone)! } : undefined,
    };
    // A retry of the same order keeps its key; an edited order gets a new one.
    const fingerprint = JSON.stringify(errandInput ?? foodInput);
    if (attempt.current.fingerprint !== fingerprint) attempt.current = { fingerprint, key: newIdempotencyKey() };
    setError("");
    try {
      const idempotencyKey = attempt.current.key;
      const order = errandInput
        ? (await createErrand({ variables: { input: { ...errandInput, idempotencyKey } } })).data?.officeCreateErrand
        : (await create({ variables: { input: { ...foodInput!, idempotencyKey } } })).data?.officeCreateOrder;
      if (!order) return;
      attempt.current = { fingerprint: "", key: newIdempotencyKey() };
      const cur = t("common.currency");
      const open = () => router.replace({ pathname: "/order/[id]", params: { id: order._id } });
      Alert.alert(
        t("neworder.placed", { id: order.orderId ?? "" }),
        [
          ...(errandMode ? [] : [`${t("neworder.itemsSum")}: ${formatPrice(cartTotal(cart), cur)}`]),
          `${t("neworder.delivery")}: ${formatPrice(order.deliveryCharges ?? 0, cur)}`,
          `${t("neworder.total")}: ${formatPrice(order.orderAmount ?? 0, cur)}`,
        ].join("\n"),
        [{ text: t("neworder.openOrder"), onPress: open }],
        { cancelable: false },
      );
    } catch (e) {
      setError(e instanceof ApolloError ? serverMessage(e, t("neworder.networkError")) : t("common.error"));
    }
  };

  const total = cartTotal(cart);
  const cur = t("common.currency");

  return (
    <Screen>
      <AppBar title={t("neworder.title")} onBack={() => router.back()} backLabel={t("common.back")} style={{ paddingHorizontal: space[4] }} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[6] }}>
        <SectionHead title={t("neworder.customer")} />
        <Field label={t("neworder.phone")}>
          <View style={{ flexDirection: "row", gap: space[2] }}>
            <TextField style={{ flex: 1 }} value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={20} />
            <Button label={t("neworder.find")} variant="secondary" loading={lookupState.loading} disabled={!normalizePhone(phone)} onPress={() => void find()} />
          </View>
        </Field>
        {lookupFailed ? <DText color="danger">{t("neworder.lookupFailed")}</DText> : null}
        {customer && customer.phone === normalizePhone(phone) ? (
          found ? (
            <Card style={{ gap: space[2] }}>
              <DText variant="h3">{customer.name || t("neworder.noName")}</DText>
              <DText variant="caption" color="inkMuted">{t("neworder.ordersCount", { n: customer.ordersCount })}</DText>
              {saved?.addresses.length ? (
                <>
                  <DText variant="label" color="inkMuted">{t("neworder.savedAddresses").toUpperCase()}</DText>
                  {saved.addresses.map((a) => (
                    <OptionRow key={a._id} hideControl title={a.label || a.deliveryAddress || ""} sub={a.label ? a.deliveryAddress ?? undefined : a.details ?? undefined} onPress={() => applySaved(a)} />
                  ))}
                </>
              ) : null}
              {saved?.lastOrders.length ? (
                <>
                  <DText variant="label" color="inkMuted">{t("neworder.lastOrders").toUpperCase()}</DText>
                  {saved.lastOrders.map((o) => (
                    <OptionRow
                      key={o._id}
                      hideControl
                      title={`${o.restaurantName ?? ""} · ${formatPrice(o.orderAmount ?? 0, t("common.currency"))}`}
                      sub={`${fmtWhen(o.createdAt)} · ${o.deliveryAddress ?? ""}`}
                      trailing={t("neworder.sameAsLast")}
                      onPress={() => applySaved(o)}
                    />
                  ))}
                </>
              ) : null}
            </Card>
          ) : (
            <DText color="inkMuted">{t("neworder.newCustomer")}</DText>
          )
        ) : null}
        <Field label={t("neworder.name")}>
          <TextField value={name} onChangeText={setName} maxLength={150} />
        </Field>

        {errandEnabled ? (
          <ChipRow style={{ paddingHorizontal: 0 }}>
            {(["FOOD", "SHOPPING", "PARCEL"] as const).map((m) => (
              <Chip key={m} label={t(`errand.mode.${m}`)} selected={mode === m} onPress={() => switchMode(m)} />
            ))}
          </ChipRow>
        ) : null}

        {errandMode ? (
          <>
            <SectionHead title={t(`errand.kind.${mode}`)} />
            <ErrandFields kind={mode === "PARCEL" ? "PARCEL" : "SHOPPING"} values={errandValues} onChange={(p) => setErrandValues((v) => ({ ...v, ...p }))} maxPurchase={settings?.errandMaxPurchase} mapCenter={pin ?? PENJIKENT} />
          </>
        ) : (
          <>
        <SectionHead title={t("neworder.merchant")} />
        <MerchantPicker selected={restaurantId} selectedName={merchantName} onPick={pickMerchant} />
        {merchantOwn ? <DText variant="bodyStrong" color="inkMuted">{t("neworder.ownDeliveryHint")}</DText> : null}

        {restaurantId ? (
          <>
            <SectionHead title={t("neworder.items")} />
            <MenuSection key={restaurantId} restaurantId={restaurantId} onAdd={(line) => setCart((cur) => addToCart(cur, line))} />
          </>
        ) : null}

        <SectionHead title={t("neworder.cart")} />
        {cart.length ? (
          <Card style={{ gap: space[3] }}>
            {cart.map((l) => (
              <View key={l.key} style={{ gap: space[1] }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space[2] }}>
                  <DText variant="bodyStrong" style={{ flexShrink: 1 }}>{l.foodTitle}{l.variationTitle && l.variationTitle !== l.foodTitle ? ` · ${l.variationTitle}` : ""}</DText>
                  <DText variant="bodyStrong">{formatPrice(lineTotal(l), t("common.currency"))}</DText>
                </View>
                {l.addons.length ? <DText variant="caption" color="inkMuted">{l.addons.map((a) => a.options.map((o) => o.title).join(", ")).join("; ")}</DText> : null}
                {l.note ? <DText variant="caption" color="inkMuted">{l.note}</DText> : null}
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <QuantityStepper size="sm" tone="quiet" value={l.quantity} min={0} onChange={(n) => setCart((cur) => setQuantity(cur, l.key, n))} label={t("neworder.quantity")} decreaseLabel={t("neworder.less")} increaseLabel={t("neworder.more")} />
                  <Button label={t("neworder.remove")} variant="ghost" size="sm" onPress={() => setCart((cur) => setQuantity(cur, l.key, 0))} />
                </View>
              </View>
            ))}
          </Card>
        ) : (
          <DText color="inkMuted">{t("neworder.cartEmpty")}</DText>
        )}
          </>
        )}

        <SectionHead title={t("neworder.delivery")} />
        {errandMode ? null : (
          <>
            <OptionRow title={t("neworder.toAddress")} checked={!pickup} onPress={() => setPickup(false)} />
            <OptionRow title={t("neworder.pickup")} sub={merchantName || undefined} checked={pickup} onPress={() => setPickup(true)} />
          </>
        )}
        {!pickup ? (
          <>
            <Field label={t("neworder.address")}>
              <TextField value={address} onChangeText={setAddress} multiline style={{ minHeight: 64, textAlignVertical: "top" }} />
            </Field>
            <Field label={t("neworder.details")}>
              <TextField value={details} onChangeText={setDetails} />
            </Field>
            <PinMap label={t("neworder.pin")} hint={pin ? t("neworder.pinHint") : t("neworder.pinMissing")} pin={pin ?? merchantPin} onChange={setPin} focusKey={`${focusKey}:${restaurantId ?? ""}:${mode}`} />
            {quote ? (
              <Card style={{ gap: space[1] }}>
                {quote.available ? (
                  <>
                    <DText variant="bodyStrong">{`${t("neworder.delivery")}: ${quoteIsFree(quote) ? t("neworder.free") : formatPrice(quoteFee(form, quote), cur)}`}</DText>
                    {quote.areaTitle ? <DText variant="caption" color="inkMuted">{t("neworder.area", { title: quote.areaTitle })}</DText> : null}
                    {!quoteIsFree(quote) && quote.freeFrom ? <DText variant="caption" color="inkMuted">{t("neworder.freeFrom", { sum: formatPrice(quote.freeFrom, cur) })}</DText> : null}
                  </>
                ) : (
                  <DText color="danger">{quote.message || t("neworder.outOfZone")}</DText>
                )}
              </Card>
            ) : null}
          </>
        ) : null}

        <SectionHead title={t("sched.title")} />
        {runsOnly(form, quote) ? (
          <>
            <DText color="inkMuted">{t("neworder.runsHint", { area: quote?.areaTitle ?? "", times: quote?.runTimes.join(", ") ?? "" })}</DText>
            {runs.length ? (
              <ChipRow style={{ paddingHorizontal: 0 }}>
                {runs.map((r) => (
                  <Chip key={r} label={`${scheduleDay(r, t)} ${fmtTime(r)}`} selected={r === run} onPress={() => setSlot(r)} />
                ))}
              </ChipRow>
            ) : (
              <DText color="danger">{t("neworder.noRuns")}</DText>
            )}
          </>
        ) : (
          <>
            <OptionRow title={t("sched.asap")} checked={!scheduled} onPress={() => setScheduled(false)} />
            <OptionRow title={t("sched.atTime")} sub={scheduled && slot != null ? scheduleWhen(slot, t) : undefined} checked={scheduled} onPress={() => setScheduled(true)} />
            {scheduled ? <SlotPicker hours={errandMode ? null : hours} day={dayStart} slot={slot} onDay={setDayStart} onSlot={setSlot} /> : null}
          </>
        )}

        {mode === "PARCEL" && errandMode ? <SectionHead title={t("errand.recipient")} /> : <Toggle label={t("neworder.otherRecipient")} value={otherRecipient} onChange={setOtherRecipient} />}
        {recipientShown ? (
          <>
            <Field label={t("neworder.recipientName")}>
              <TextField value={recipientName} onChangeText={setRecipientName} />
            </Field>
            <Field label={t("neworder.recipientPhone")}>
              <TextField value={recipientPhone} onChangeText={setRecipientPhone} keyboardType="phone-pad" maxLength={20} />
            </Field>
          </>
        ) : null}

        <Field label={t("neworder.comment")}>
          <TextField value={comment} onChangeText={setComment} multiline maxLength={500} style={{ minHeight: 64, textAlignVertical: "top" }} />
        </Field>

        <SectionHead title={t("neworder.summary")} />
        <Card style={{ gap: space[1] }}>
          {errandMode ? (
            parseAmount(errandValues.budget) != null ? <DText color="inkMuted">{`${t("errand.budget")}: ${formatPrice(parseAmount(errandValues.budget)!, cur)}`}</DText> : null
          ) : (
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <DText>{t("neworder.itemsSum")}</DText>
              <DText variant="price">{formatPrice(total, cur)}</DText>
            </View>
          )}
          {quote?.available ? (
            <>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <DText>{t("neworder.delivery")}</DText>
                <DText variant="price">{quoteIsFree(quote) ? t("neworder.free") : formatPrice(quoteFee(form, quote), cur)}</DText>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <DText variant="h3">{t("neworder.total")}</DText>
                <DText variant="price">{formatPrice(payable(form, errandMode ? 0 : total, quote), cur)}</DText>
              </View>
            </>
          ) : null}
          <DText variant="caption" color="inkMuted">{t("neworder.serverTotal")}</DText>
        </Card>
      </ScrollView>
      <View style={{ padding: space[4], paddingBottom: Math.max(insets.bottom, space[4]), gap: space[2], backgroundColor: c.surfaceRaised, borderTopWidth: 1, borderTopColor: c.line }}>
        {error ? <DText color="danger">{error}</DText> : null}
        {issues.length ? <DText variant="caption" color="inkMuted">{t("neworder.missing", { list: issues.map((i) => t(`neworder.issue.${i}`)).join(", ") })}</DText> : null}
        <Button label={t("neworder.submit")} variant="primary" size="lg" block loading={creating.loading || creatingErrand.loading} disabled={issues.length > 0} onPress={() => void submit()} />
      </View>
    </Screen>
  );
}

// Search and choice of the merchant; closed or paused ones are marked and cannot be chosen.
function MerchantPicker({ selected, selectedName, onPick }: { selected: string | null; selectedName: string; onPick: (id: string, name: string, point: Point, hours: Hours, own: boolean) => void }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);
  const { data, loading, error, refetch } = useQuery(OFFICE_MERCHANTS, { variables: { search: query || undefined, limit: MERCHANTS_LIMIT }, fetchPolicy: "cache-and-network" });
  const list = data?.officeMerchants ?? [];
  return (
    <View style={{ gap: space[2] }}>
      {selected ? <DText variant="caption" color="inkMuted">{t("neworder.chosen", { name: selectedName })}</DText> : null}
      <SearchField value={search} onChangeText={setSearch} placeholder={t("merchants.search")} accessibilityLabel={t("merchants.search")} onClear={() => setSearch("")} clearLabel={t("common.clear")} />
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={() => void refetch()} />
      ) : (
        list.map((m) => {
          const off = !m.isActive || !m.isAvailable;
          return (
            <OptionRow
              key={m._id}
              title={m.name}
              sub={off ? t("neworder.merchantClosed") : m.address}
              checked={m._id === selected}
              onPress={off ? undefined : () => onPick(m._id, m.name, { latitude: m.location.latitude ?? PENJIKENT.latitude, longitude: m.location.longitude ?? PENJIKENT.longitude }, m.openingTimes ?? null, !!m.ownDelivery)}
            />
          );
        })
      )}
      {!loading && !error && !list.length ? <Empty text={t("merchants.empty")} /> : null}
    </View>
  );
}

// Day and 15-minute time of a scheduled order; the slots follow the merchant's opening hours.
function SlotPicker({ hours, day, slot, onDay, onSlot }: { hours: Hours; day: number | null; slot: number | null; onDay: (d: number) => void; onSlot: (s: number) => void }) {
  const { t } = useTranslation();
  const days = useMemo(() => scheduleDays(Date.now(), hours), [hours]);
  const current = days.find((d) => d.start === day) ?? days[0];
  if (!current) return <DText color="inkMuted">{t("sched.noSlots")}</DText>;
  return (
    <View style={{ gap: space[2] }}>
      <ChipRow style={{ paddingHorizontal: 0 }}>
        {days.map((d) => (
          <Chip key={d.start} label={scheduleDay(d.slots[0], t)} selected={d === current} onPress={() => onDay(d.start)} />
        ))}
      </ChipRow>
      <ChipRow style={{ paddingHorizontal: 0 }}>
        {current.slots.map((s) => (
          <Chip key={s} label={fmtTime(s)} selected={s === slot} onPress={() => onSlot(s)} />
        ))}
      </ChipRow>
    </View>
  );
}

// Menu of the chosen merchant by category; a tap on a dish opens its options.
function MenuSection({ restaurantId, onAdd }: { restaurantId: string; onAdd: (line: Omit<CartLine, "key">) => void }) {
  const { t } = useTranslation();
  const menu = useMenu(restaurantId);
  const { addons, options } = useAddons(restaurantId);
  const [food, setFood] = useState<Food | null>(null);
  const categories = menu.data?.officeMenu ?? [];

  if (menu.loading && !menu.data) return <Loading />;
  if ((menu.error && !menu.data) || addons.error || options.error) {
    return <ErrorState label={t("neworder.menuError")} retry={t("common.retry")} onRetry={() => void Promise.all([menu.refetch(), addons.refetch(), options.refetch()])} />;
  }
  const ready = !!addons.data && !!options.data;
  const shown = categories.map((cat) => ({ ...cat, foods: (cat.foods ?? []).filter((f) => f.isActive !== false) })).filter((cat) => cat.foods.length);
  return (
    <View style={{ gap: space[3] }}>
      {!shown.length ? <Empty text={t("neworder.menuEmpty")} /> : null}
      {shown.map((cat) => (
        <View key={cat._id} style={{ gap: space[2] }}>
          <DText variant="h3">{cat.title}</DText>
          {cat.foods.map((f) => {
            const vars = f.variations ?? [];
            const open = vars.filter((v) => !v.isOutOfStock);
            const out = f.isOutOfStock || !open.length;
            const from = open.length ? Math.min(...open.map((v) => v.price ?? 0)) : 0;
            return (
              <Card key={f._id} onPress={out || !ready ? undefined : () => setFood(f)} style={out ? { opacity: 0.55 } : undefined}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space[2] }}>
                  <DText variant="bodyStrong" style={{ flexShrink: 1 }}>{f.title}</DText>
                  {out ? <StatusPill label={t("neworder.outOfStock")} tone="neutral" /> : <DText variant="price">{`${vars.length > 1 ? `${t("neworder.from")} ` : ""}${formatPrice(from, t("common.currency"))}`}</DText>}
                </View>
              </Card>
            );
          })}
        </View>
      ))}
      <ItemSheet
        food={food}
        addons={addons.data?.officeAddons ?? []}
        options={options.data?.officeOptions ?? []}
        onAdd={(line) => {
          onAdd(line);
          setFood(null);
        }}
        onClose={() => setFood(null)}
      />
    </View>
  );
}

export default withCapability("dispatch", NewOrder);
