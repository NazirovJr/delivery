import React, { ReactNode, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  PressableProps,
  ScrollView,
  StyleProp,
  StyleSheet,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";
import { Icon, IconName } from "./Icon";
import { DText, useDastras } from "./theme";
import { opacityDisabled, radius, space, type } from "./tokens";

// NativeWind's css-interop drops function styles on Pressable, so pressed state is tracked here.
export function Press({ style, pressedStyle, onPressIn, onPressOut, ...rest }: Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle>; pressedStyle?: StyleProp<ViewStyle> }) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => { setPressed(true); onPressIn?.(e); }}
      onPressOut={(e) => { setPressed(false); onPressOut?.(e); }}
      style={[style, pressed && pressedStyle]}
    />
  );
}

export function Wordmark({ size = "md", tone, tagline }: { size?: "sm" | "md" | "lg"; tone?: "saffron"; tagline?: string }) {
  const { c } = useDastras();
  const fontSize = { sm: 20, md: 28, lg: 44 }[size];
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Dastras" style={{ alignItems: "flex-start" }}>
      <DText variant="wordmark" maxFontSizeMultiplier={1.3} style={{ fontSize, lineHeight: fontSize * 1.05, color: tone ? c.saffron : c.ink }}>
        DASTRAS
      </DText>
      {tagline ? (
        <DText variant="label" style={{ marginTop: space[1], color: tone ? c.onNavy : c.inkMuted }}>
          {tagline}
        </DText>
      ) : null}
    </View>
  );
}

type ButtonVariant = "primary" | "secondary" | "quiet" | "dark" | "ghost" | "danger";

export type ButtonProps = Omit<PressableProps, "style" | "children"> & {
  label: string;
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  icon?: IconName;
  iconRight?: IconName;
  trailing?: string;
  block?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, variant = "quiet", size = "md", icon, iconRight, trailing, block, loading, disabled, style, ...rest }: ButtonProps) {
  const { c } = useDastras();
  const palette: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
    primary: { bg: c.saffron, fg: c.onSaffron },
    secondary: { bg: c.blue, fg: c.onBlue },
    quiet: { bg: c.surfaceRaised, fg: c.ink, border: c.line },
    dark: { bg: c.navy, fg: c.onNavy },
    ghost: { bg: "transparent", fg: c.blue },
    danger: { bg: c.dangerSoft, fg: c.danger },
  };
  const p = palette[variant];
  const h = { sm: 40, md: 48, lg: 56 }[size];
  const off = disabled || loading;
  return (
    <Press
      accessibilityRole="button"
      // Without its own label an Android button stays "busy" for the screen reader after the first loading
      accessibilityLabel={trailing ? `${label}, ${trailing}` : label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      hitSlop={size === "sm" ? 4 : 0}
      pressedStyle={{ transform: [{ scale: 0.98 }] }}
      style={[
        {
          minHeight: h,
          paddingHorizontal: variant === "ghost" ? space[2] : size === "lg" ? space[6] : size === "sm" ? space[4] : space[5],
          borderRadius: size === "sm" ? radius.sm : radius.md,
          backgroundColor: p.bg,
          borderWidth: p.border ? 1 : 0,
          borderColor: p.border,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: trailing && !loading ? "space-between" : "center",
          gap: space[2],
          paddingVertical: space[1],
          alignSelf: block ? "stretch" : "flex-start",
          opacity: off && !loading ? opacityDisabled : 1,
        },
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={p.fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={20} color={p.fg} /> : null}
          <DText
            variant="bodyStrong"
            numberOfLines={trailing ? 1 : 2}
            adjustsFontSizeToFit={!!trailing}
            minimumFontScale={0.7}
            style={{
              textAlign: "center",
              color: p.fg,
              fontFamily: variant === "primary" ? type.price.fontFamily : type.bodyStrong.fontFamily,
              fontSize: size === "lg" ? 16 : size === "sm" ? 14 : 15,
              flexShrink: 1,
            }}
          >
            {label}
          </DText>
          {trailing ? <DText variant="price" style={{ color: p.fg, fontSize: 16 }}>{trailing}</DText> : null}
          {iconRight ? <Icon name={iconRight} size={20} color={p.fg} /> : null}
        </>
      )}
    </Press>
  );
}

export function IconButton({
  icon,
  label,
  variant,
  size,
  badge,
  onPress,
  disabled,
  style,
}: {
  icon: IconName;
  label: string;
  variant?: "saffron" | "blue" | "ghost" | "glass";
  size?: "sm";
  badge?: number | string;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { c, shadow } = useDastras();
  const d = size === "sm" ? 36 : 44;
  const bg = variant === "saffron" ? c.saffron : variant === "blue" ? c.blue : variant === "ghost" ? "transparent" : c.surfaceRaised;
  const fg = variant === "saffron" ? c.onSaffron : variant === "blue" ? c.onBlue : c.ink;
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={(48 - d) / 2}
      pressedStyle={disabled ? null : { opacity: 0.85 }}
      style={[
        {
          width: d,
          height: d,
          borderRadius: radius.pill,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: bg,
          borderWidth: !variant ? 1 : 0,
          borderColor: c.line,
          opacity: disabled ? opacityDisabled : 1,
        },
        variant === "glass" ? shadow.card : null,
        style,
      ]}
    >
      <Icon name={icon} size={size === "sm" ? 18 : 22} color={fg} />
      {badge ? (
        <View style={[styles.dot, { backgroundColor: c.blue, borderColor: c.surfaceRaised }]}>
          <DText variant="label" maxFontSizeMultiplier={1.3} style={{ color: c.onBlue, fontSize: 11, lineHeight: 14 }}>{badge}</DText>
        </View>
      ) : null}
    </Press>
  );
}

export function AppBar({
  title,
  subtitle,
  location,
  onLocation,
  onBack,
  backLabel,
  leading,
  actions,
  style,
}: ({
  title: string;
  subtitle?: string;
  location?: boolean;
  onLocation?: () => void;
  leading?: ReactNode;
  actions?: ReactNode;
  style?: StyleProp<ViewStyle>;
} & ({ onBack?: undefined; backLabel?: undefined } | { onBack: () => void; backLabel: string }))) {
  const { c } = useDastras();
  return (
    <View style={[styles.appbar, style]}>
      {onBack ? <IconButton icon="chevron-left" label={backLabel} onPress={onBack} /> : leading ?? null}
      {location ? (
        <Pressable accessibilityRole="button" onPress={onLocation} hitSlop={4} style={{ flex: 1, minWidth: 0 }}>
          <DText variant="caption" color="inkMuted">{subtitle}</DText>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
            <DText variant="h3" numberOfLines={2} style={{ flexShrink: 1 }}>{title}</DText>
            <Icon name="chevron-down" size={18} color={c.ink} />
          </View>
        </Pressable>
      ) : (
        <View style={{ flex: 1, minWidth: 0 }}>
          <DText variant="h3" numberOfLines={2} accessibilityRole="header">{title}</DText>
          {subtitle ? <DText variant="caption" color="inkMuted" numberOfLines={2}>{subtitle}</DText> : null}
        </View>
      )}
      {actions ? <View style={{ flexDirection: "row", gap: space[2], padding: 2, margin: -2 }}>{actions}</View> : null}
    </View>
  );
}

export type SearchFieldProps = TextInputProps & { placeholder: string; accessibilityLabel: string } & (
  | { onClear?: undefined; clearLabel?: undefined }
  | { onClear: () => void; clearLabel: string }
) &
  ({ onFilter?: undefined; filterLabel?: undefined } | { onFilter: () => void; filterLabel: string });

export function SearchField({ onFilter, filterLabel, onClear, clearLabel, style, ...rest }: SearchFieldProps) {
  const { c } = useDastras();
  return (
    <View style={[styles.search, { backgroundColor: c.surfaceRaised, borderColor: c.line }, style]}>
      <Icon name="search" size={20} color={c.inkMuted} />
      {rest.editable === false ? (
        // A button to the search screen: a long hint in a disabled input wraps and is cut on Android
        <DText color="inkMuted" numberOfLines={1} style={{ flex: 1 }}>{rest.placeholder}</DText>
      ) : (
        <TextInput
          placeholderTextColor={c.inkMuted}
          numberOfLines={1}
          style={[type.body, { flex: 1, color: c.ink, paddingVertical: 0 }]}
          {...rest}
        />
      )}
      {onClear ? <IconButton icon="close" label={clearLabel} variant="ghost" size="sm" onPress={onClear} /> : null}
      {onFilter ? <IconButton icon="sliders" label={filterLabel} variant="ghost" size="sm" onPress={onFilter} /> : null}
    </View>
  );
}

export function Chip({ label, selected, icon, onPress }: { label: string; selected?: boolean; icon?: IconName; onPress?: () => void }) {
  const { c } = useDastras();
  const fg = selected ? c.surface : c.ink;
  return (
    <Press
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      style={[
        styles.chip,
        { backgroundColor: selected ? c.ink : c.surfaceRaised, borderColor: selected ? c.ink : c.line },
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <DText variant="bodyStrong" style={{ color: fg, fontSize: 14, lineHeight: 20, flexShrink: 1 }}>{label}</DText>
    </Press>
  );
}

export function ChipRow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    // flexGrow 0: a horizontal ScrollView otherwise stretches down a column.
    // The 4px padding makes room for the chips' hitSlop, the negative margin takes it back from the layout.
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginVertical: -4 }} contentContainerStyle={[{ gap: space[2], paddingHorizontal: space[4], paddingVertical: 4 }, style]}>
      {children}
    </ScrollView>
  );
}

export function StatusPill({ label, tone = "neutral", icon }: { label: string; tone?: "blue" | "saffron" | "neutral" | "danger" | "glass"; icon?: IconName }) {
  const { c, shadow } = useDastras();
  const t = {
    neutral: { bg: c.surfaceSunken, fg: c.ink },
    saffron: { bg: c.saffron, fg: c.onSaffron },
    blue: { bg: c.blueSoft, fg: c.blue },
    danger: { bg: c.dangerSoft, fg: c.danger },
    glass: { bg: c.surfaceRaised, fg: c.ink },
  }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: t.bg }, tone === "glass" ? shadow.card : null]}>
      {icon ? <Icon name={icon} size={14} strokeWidth={2.2} color={t.fg} /> : null}
      <DText variant="label" style={{ color: t.fg, flexShrink: 1 }} numberOfLines={2}>{label}</DText>
    </View>
  );
}

export function SectionHead({ title, action, onAction, style }: { title: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.sectionHead, style]}>
      <DText variant="h2" accessibilityRole="header" style={{ flexShrink: 1 }}>{title}</DText>
      {action ? (
        <Pressable accessibilityRole="link" onPress={onAction} hitSlop={14}>
          <DText variant="bodyStrong" color="blue" style={{ fontSize: 14 }}>{action}</DText>
        </Pressable>
      ) : null}
    </View>
  );
}

export type QuantityLabels = { label: string; decreaseLabel: string; increaseLabel: string };

export function QuantityStepper({
  value,
  onChange,
  min = 0,
  max = 99,
  size,
  tone,
  label,
  decreaseLabel,
  increaseLabel,
}: QuantityLabels & {
  value: number;
  onChange?: (n: number) => void;
  min?: number;
  max?: number;
  size?: "sm" | "lg";
  tone?: "quiet";
}) {
  const { c } = useDastras();
  const h = size === "sm" ? 36 : size === "lg" ? 56 : 48;
  const pad = size === "sm" ? 2 : 4;
  const btn = size === "sm" ? 32 : size === "lg" ? 48 : 40;
  // Widens each button to 48: outwards over the padding, inwards over the number.
  const slop = (side: "left" | "right") => {
    const y = (48 - btn) / 2;
    const out = Math.min(pad, y);
    const inner = Math.max(0, 48 - btn - out);
    return { top: y, bottom: y, left: side === "left" ? out : inner, right: side === "right" ? out : inner };
  };
  const bg = tone === "quiet" ? c.surfaceSunken : c.saffron;
  const fg = tone === "quiet" ? c.ink : c.onSaffron;
  const set = (n: number) => onChange?.(Math.max(min, Math.min(max, n)));
  const step = (d: number, icon: IconName, label: string, off: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={off}
      hitSlop={slop(d < 0 ? "left" : "right")}
      onPress={() => set(value + d)}
      style={{ width: btn, height: btn, alignItems: "center", justifyContent: "center", opacity: off ? opacityDisabled : 1 }}
    >
      <Icon name={icon} size={18} strokeWidth={2.2} color={fg} />
    </Pressable>
  );
  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ now: value, min, max }}
      style={{ minHeight: h, padding: pad, borderRadius: size === "sm" ? radius.sm : radius.md, backgroundColor: bg, flexDirection: "row", alignItems: "center", alignSelf: "flex-start" }}
    >
      {step(-1, "minus", decreaseLabel, value <= min)}
      <DText variant="bodyStrong" style={{ color: fg, minWidth: 28, textAlign: "center", fontFamily: type.price.fontFamily }}>{value}</DText>
      {step(1, "plus", increaseLabel, value >= max)}
    </View>
  );
}

export function Spinner({ size = "large" }: { size?: "small" | "large" }) {
  const { c } = useDastras();
  return <ActivityIndicator size={size} color={c.blue} />;
}

const styles = StyleSheet.create({
  dot: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 18,
    minHeight: 18,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  appbar: { flexDirection: "row", alignItems: "center", gap: space[3], minHeight: 56, paddingVertical: space[2], paddingHorizontal: space[4] },
  search: { flexDirection: "row", alignItems: "center", gap: space[2], minHeight: 52, paddingLeft: space[4], paddingRight: space[2], borderRadius: radius.md, borderWidth: 1 },
  chip: { flexDirection: "row", alignItems: "center", gap: space[2], minHeight: 40, maxWidth: "100%", paddingVertical: space[1], paddingHorizontal: space[4], borderRadius: radius.pill, borderWidth: 1 },
  pill: { flexDirection: "row", alignItems: "center", gap: space[1], minHeight: 26, paddingHorizontal: space[2], borderRadius: radius.pill, alignSelf: "flex-start" },
  sectionHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: space[3] },
});
