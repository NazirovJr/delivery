import React, { ReactNode, createContext, useContext, useState } from "react";
import { Image, ImageSourcePropType, Pressable, StyleProp, StyleSheet, View, ViewStyle, useWindowDimensions } from "react-native";
import { Atlas } from "./Atlas";
import { Button, IconButton, Press, QuantityLabels, QuantityStepper } from "./controls";
import { Icon, IconName } from "./Icon";
import { DText, useDastras } from "./theme";
import { formatPrice } from "./format";
import { radius, space } from "./tokens";

export function Card({ children, style, onPress, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; padded?: boolean }) {
  const { c, shadow } = useDastras();
  const base = [{ backgroundColor: c.surfaceRaised, borderRadius: radius.md, padding: padded ? space[4] : 0 }, shadow.card, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Press accessibilityRole="button" onPress={onPress} style={base} pressedStyle={{ opacity: 0.92 }}>
      {children}
    </Press>
  );
}

export function CategoryTile({ icon, label, tone = "blue", onPress }: { icon: IconName; label: string; tone?: "blue" | "saffron" | "neutral"; onPress?: () => void }) {
  const { c, shadow } = useDastras();
  const t = { blue: [c.blueSoft, c.blue], saffron: [c.saffronSoft, c.ink], neutral: [c.surfaceSunken, c.inkMuted] }[tone];
  return (
    <Press
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.cat, { backgroundColor: c.surfaceRaised }, shadow.card]}
      pressedStyle={{ opacity: 0.9 }}
    >
      <View style={[styles.catIcon, { backgroundColor: t[0] }]}>
        <Icon name={icon} size={26} color={t[1]} />
      </View>
      <DText variant="caption" numberOfLines={label.includes(" ") ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.3} style={{ fontFamily: "Onest-SemiBold", textAlign: "center" }}>{label}</DText>
    </Press>
  );
}

// A hook the app may provide to serve pictures from its own disk cache; by default the address is used as is.
export const PhotoUriContext = createContext<(uri?: string | null) => string | null | undefined>((uri) => uri);

export function PhotoSlot({
  source,
  uri,
  ratio = 4 / 3,
  tone = "neutral",
  icon = "image",
  iconSize = 28,
  label,
  rounded = true,
  style,
}: {
  source?: ImageSourcePropType;
  uri?: string | null;
  ratio?: number;
  tone?: "neutral" | "blue" | "saffron";
  icon?: IconName;
  iconSize?: number;
  label?: string;
  rounded?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useDastras();
  const frame = [{ width: "100%" as const, aspectRatio: ratio, borderRadius: rounded ? radius.sm : 0, overflow: "hidden" as const }, style];
  const usePhotoUri = useContext(PhotoUriContext);
  const saved = usePhotoUri(uri);
  // A saved copy that does not open gives way to the address
  const [broken, setBroken] = useState<string>();
  const shown = saved && saved === broken ? uri : saved;
  const src = source ?? (shown ? { uri: shown } : null);
  if (src) return <View style={frame}><Image source={src} style={{ width: "100%", height: "100%" }} resizeMode="cover" onError={saved ? () => setBroken(saved) : undefined} /></View>;
  const t = { neutral: [c.surfaceSunken, c.inkMuted], blue: [c.blueSoft, c.blue], saffron: [c.saffronSoft, c.ink] }[tone];
  return (
    <View style={[frame, { backgroundColor: t[0], alignItems: "center", justifyContent: "center", gap: space[1] }]}>
      <Icon name={icon} size={iconSize} strokeWidth={1.5} color={t[1]} />
      {label ? <DText variant="label" style={{ color: t[1], fontFamily: "Onest-Medium" }}>{label}</DText> : null}
    </View>
  );
}

export function PromoCard({
  title,
  kicker,
  text,
  cta,
  onCta,
  tone = "navy",
  fabric = "abr",
  seed,
  media,
}: {
  title: string;
  kicker?: string;
  text?: string;
  cta?: string;
  onCta?: () => void;
  tone?: "navy" | "light" | "saffron";
  fabric?: "abr" | "khan";
  seed?: number;
  media?: ReactNode;
}) {
  const { c, shadow } = useDastras();
  const bg = { navy: c.navy, light: c.surfaceRaised, saffron: c.saffron }[tone];
  const fg = { navy: c.onNavy, light: c.ink, saffron: c.onSaffron }[tone];
  const sub = tone === "light" ? c.inkMuted : fg;
  return (
    <View style={[styles.promo, { backgroundColor: bg, borderColor: c.line, borderWidth: tone === "navy" ? StyleSheet.hairlineWidth : 0 }, tone === "light" ? shadow.card : null]}>
      <View style={styles.promoFabric}>
        {media ?? <Atlas kind={fabric} height="100%" ground={tone === "navy" ? "dark" : "light"} seed={seed} />}
      </View>
      <View style={styles.promoBody}>
        {kicker ? (
          <View style={[styles.kicker, { backgroundColor: c.saffron }]}>
            <DText variant="label" style={{ color: c.onSaffron }}>{kicker}</DText>
          </View>
        ) : null}
        <DText variant="promo" style={{ color: fg }}>{title}</DText>
        {text ? <DText variant="caption" style={{ color: sub, fontFamily: "Onest-Regular" }}>{text}</DText> : null}
        {cta ? <Button label={cta} size="sm" variant={tone === "saffron" ? "dark" : "primary"} onPress={onCta} style={{ marginTop: space[1] }} /> : null}
      </View>
    </View>
  );
}

export function ProductCard({
  title,
  price,
  oldPrice,
  meta,
  image,
  tone,
  icon = "bowl",
  badge,
  quantity = 0,
  onAdd,
  onQuantityChange,
  onPress,
  layout = "grid",
  addLabel,
  stepperLabels,
  currency,
  style,
}: ({
  title: string;
  price: number;
  oldPrice?: number | null;
  meta?: string;
  image?: string | null;
  tone?: "neutral" | "blue" | "saffron";
  icon?: IconName;
  badge?: ReactNode;
  quantity?: number;
  onPress?: () => void;
  layout?: "grid" | "row";
  currency?: string;
  style?: StyleProp<ViewStyle>;
} & ({ onAdd?: undefined; addLabel?: undefined } | { onAdd: () => void; addLabel: string }) &
  (
    | { onQuantityChange?: undefined; stepperLabels?: undefined }
    | { onQuantityChange: (n: number) => void; stepperLabels: QuantityLabels }
  ))) {
  const { c, shadow } = useDastras();
  const row = layout === "row";
  const showStepper = quantity > 0 && !!onQuantityChange && !!stepperLabels;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={[styles.card, { backgroundColor: c.surfaceRaised, flexDirection: row ? "row" : "column" }, shadow.card, style]}
    >
      <View style={row ? { width: 104, padding: space[2], paddingRight: 0 } : { padding: space[2], paddingBottom: 0 }}>
        <PhotoSlot uri={image} tone={tone} icon={icon} ratio={row ? 1 : 4 / 3} />
        {badge ? <View style={styles.badge}>{badge}</View> : null}
      </View>
      <View style={{ flex: 1, padding: space[3], gap: 2 }}>
        <DText variant="bodyStrong" numberOfLines={2} style={{ lineHeight: 20 }}>{title}</DText>
        {meta ? <DText variant="caption" color="inkMuted" numberOfLines={2}>{meta}</DText> : null}
        <View style={[styles.foot, showStepper && !row ? { flexDirection: "column", alignItems: "stretch" } : null]}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: space[2], flexWrap: "wrap", flexShrink: 1 }}>
            <DText variant="price" style={{ fontSize: 16, flexShrink: 1 }}>{formatPrice(price, currency)}</DText>
            {oldPrice ? (
              <DText variant="caption" color="inkMuted" style={{ textDecorationLine: "line-through" }}>{formatPrice(oldPrice, currency)}</DText>
            ) : null}
          </View>
          {showStepper && stepperLabels ? (
            <QuantityStepper {...stepperLabels} value={quantity} onChange={onQuantityChange} size="lg" />
          ) : onAdd ? (
            <IconButton icon="plus" label={`${addLabel}: ${title}`} variant="saffron" onPress={onAdd} style={styles.add} />
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

export function CartBar({ count, total, eta, label, onPress, currency }: { count: number; total: number; eta?: string; label: string; onPress?: () => void; currency?: string }) {
  const { c, shadow } = useDastras();
  const { width, fontScale } = useWindowDimensions();
  const tight = width / fontScale < 300;
  return (
    <Press accessibilityRole="button" onPress={onPress} style={[styles.cartbar, { backgroundColor: c.saffron }, shadow.float]} pressedStyle={{ opacity: 0.94 }}>
      <View style={[styles.cartCount, { backgroundColor: c.navy }]}>
        <DText variant="price" style={{ color: c.onNavy, fontSize: 16 }}>{count}</DText>
      </View>
      <View style={{ flex: 1 }}>
        <DText variant="bodyStrong" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: c.onSaffron, fontFamily: "Onest-Bold" }}>{label}</DText>
        {eta ? <DText variant="caption" numberOfLines={1} style={{ color: c.onSaffron }}>{eta}</DText> : null}
      </View>
      <DText variant="price" style={{ color: c.onSaffron, fontSize: 16 }}>{formatPrice(total, currency)}</DText>
      {tight ? null : <Icon name="chevron-right" size={20} color={c.onSaffron} />}
    </Press>
  );
}

export function OptionRow({
  title,
  sub,
  icon,
  trailing,
  checked,
  multiple,
  onPress,
  hideControl,
}: {
  title: string;
  sub?: string;
  icon?: IconName;
  trailing?: string;
  checked?: boolean;
  multiple?: boolean;
  onPress?: () => void;
  hideControl?: boolean;
}) {
  const { c } = useDastras();
  return (
    <Pressable
      accessibilityRole={multiple ? "checkbox" : "radio"}
      accessibilityState={{ checked: !!checked }}
      onPress={onPress}
      style={[styles.option, { backgroundColor: c.surfaceRaised, borderColor: checked ? c.blue : c.line, borderWidth: checked ? 2 : 1 }]}
    >
      {icon ? (
        <View style={[styles.optionIcon, { backgroundColor: c.blueSoft }]}>
          <Icon name={icon} size={22} color={c.blue} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <DText variant="bodyStrong" style={{ lineHeight: 20 }}>{title}</DText>
        {sub ? <DText variant="caption" color="inkMuted">{sub}</DText> : null}
      </View>
      {trailing ? <DText variant="caption" color="inkMuted" style={{ flexShrink: 1 }}>{trailing}</DText> : null}
      {hideControl ? null : multiple ? (
        <View style={[styles.box, { borderColor: checked ? c.blue : c.line, backgroundColor: checked ? c.blue : "transparent" }]}>
          {checked ? <Icon name="check" size={16} strokeWidth={2.4} color={c.onBlue} /> : null}
        </View>
      ) : (
        <View style={[styles.radio, { borderColor: checked ? c.blue : c.line, borderWidth: checked ? 7 : 2 }]} />
      )}
    </Pressable>
  );
}

export type OrderStep = { label: string; sub?: string; time?: string; icon?: IconName };

export function OrderTracker({ steps, current }: { steps: OrderStep[]; current: number }) {
  const { c } = useDastras();
  return (
    <View>
      {steps.map((s, i) => {
        const done = i < current;
        const cur = i === current;
        const last = i === steps.length - 1;
        return (
          <View key={i} style={{ flexDirection: "row", gap: space[3], paddingBottom: last ? 0 : space[4] }} accessibilityState={{ selected: cur }}>
            {!last ? <View style={[styles.trackLine, { backgroundColor: done ? c.blue : c.line }]} /> : null}
            <View
              style={[
                styles.trackNode,
                { backgroundColor: done ? c.blue : cur ? c.saffron : c.surfaceSunken },
                cur ? { borderWidth: 5, borderColor: c.saffronSoft, width: 46, height: 46, margin: -5 } : null,
              ]}
            >
              <Icon name={done ? "check" : s.icon ?? "clock"} size={18} strokeWidth={2} color={done ? c.onBlue : cur ? c.onSaffron : c.inkMuted} />
            </View>
            <View style={{ flex: 1, paddingTop: 7 }}>
              <DText variant="bodyStrong" style={{ color: done || cur ? c.ink : c.inkMuted }}>{s.label}</DText>
              {s.sub ? <DText variant="caption" color="inkMuted">{s.sub}</DText> : null}
            </View>
            <DText variant="caption" color="inkMuted" style={{ paddingTop: 9 }}>{s.time ?? ""}</DText>
          </View>
        );
      })}
    </View>
  );
}

export type NavItem = { icon: IconName; label: string; badge?: number | string };

export function BottomNav({ items, active, onChange, bottomInset = 0 }: { items: NavItem[]; active: number; onChange?: (i: number) => void; bottomInset?: number }) {
  const { c } = useDastras();
  return (
    <View accessibilityRole="tablist" style={[styles.nav, { backgroundColor: c.surfaceRaised, borderTopColor: c.line, paddingBottom: Math.max(bottomInset, space[2]) + space[1] }]}>
      {items.map((it, i) => {
        const on = i === active;
        return (
          <Pressable key={it.label} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange?.(i)} style={styles.navItem}>
            <View style={styles.navIcon}>
              {/* Mounted rather than recoloured: Android drops the radius when a background changes on update. */}
              {on ? <View style={[styles.navPill, { backgroundColor: c.saffron }]} /> : null}
              <Icon name={it.icon} size={22} color={on ? c.onSaffron : c.inkMuted} />
              {it.badge ? (
                <View style={[styles.navDot, { backgroundColor: c.blue, borderColor: c.surfaceRaised }]}>
                  <DText variant="label" maxFontSizeMultiplier={1.3} style={{ color: c.onBlue, fontSize: 11, lineHeight: 14 }}>{it.badge}</DText>
                </View>
              ) : null}
            </View>
            <DText variant="label" style={{ color: on ? c.ink : c.inkMuted }} numberOfLines={1} maxFontSizeMultiplier={1.3}>{it.label}</DText>
          </Pressable>
        );
      })}
    </View>
  );
}

// A thin khan ribbon for the top edge of a sheet.
export function SheetRibbon() {
  // width "auto": an absolute child's 100% resolves against the padded content box.
  return <Atlas kind="khan" width="auto" height={6} feather={2} style={{ position: "absolute", left: 0, right: 0, top: 0 }} />;
}

const styles = StyleSheet.create({
  cat: { flex: 1, alignItems: "center", gap: space[2], paddingTop: space[3], paddingBottom: space[2], paddingHorizontal: space[1], borderRadius: radius.md },
  catIcon: { width: 48, height: 48, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  promo: { minHeight: 156, borderRadius: radius.lg, overflow: "hidden", flexDirection: "row" },
  promoFabric: { position: "absolute", top: 0, right: 0, bottom: 0, width: "46%", overflow: "hidden", borderTopLeftRadius: 140, borderBottomLeftRadius: 140 },
  promoBody: { width: "60%", padding: space[5], gap: space[2], alignItems: "flex-start" },
  kicker: { paddingHorizontal: space[2], paddingVertical: 2, borderRadius: radius.pill },
  card: { borderRadius: radius.md, overflow: "hidden" },
  add: { width: 48, height: 48, marginLeft: "auto" },
  badge: { position: "absolute", left: space[4], top: space[4] },
  foot: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: space[2], marginTop: "auto", paddingTop: space[2] },
  cartbar: { flexDirection: "row", alignItems: "center", gap: space[3], minHeight: 60, paddingVertical: space[2], paddingLeft: space[2], paddingRight: space[4], borderRadius: radius.lg },
  cartCount: { minWidth: 44, minHeight: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  option: { flexDirection: "row", alignItems: "center", gap: space[3], minHeight: 56, paddingVertical: space[2], paddingHorizontal: space[4], borderRadius: radius.md },
  optionIcon: { width: 40, height: 40, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  radio: { width: 22, height: 22, borderRadius: radius.pill },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  trackLine: { position: "absolute", left: 17, top: 38, bottom: 2, width: 2, borderRadius: 2 },
  trackNode: { width: 36, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  nav: { flexDirection: "row", justifyContent: "space-around", paddingTop: space[2], paddingHorizontal: space[2], borderTopWidth: StyleSheet.hairlineWidth },
  navItem: { flex: 1, alignItems: "center", gap: 2, paddingVertical: space[1], minHeight: 48 },
  navIcon: { width: 56, height: 32, alignItems: "center", justifyContent: "center" },
  navPill: { ...StyleSheet.absoluteFillObject, borderRadius: 16 },
  navDot: { position: "absolute", top: -2, right: 8, minWidth: 18, minHeight: 18, paddingHorizontal: 4, borderRadius: radius.pill, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
