// Generated from design/tokens.json — keep both in step.
import { Platform, TextStyle, ViewStyle } from "react-native";

export type Scheme = "light" | "dark";

const light = {
  surface: "#f5f7fc",
  surfaceRaised: "#ffffff",
  surfaceSunken: "#eaeef7",
  line: "#dde3f0",
  ink: "#0e1633",
  inkMuted: "#56607e",
  blue: "#1c3fb7",
  blueSoft: "#e6ecfc",
  onBlue: "#ffffff",
  navy: "#0c1a4f",
  onNavy: "#f5f7fc",
  saffron: "#ffc400",
  saffronSoft: "#fff4cc",
  onSaffron: "#0e1633",
  danger: "#c62a1f",
  dangerSoft: "#fde6e4",
  focus: "#1c3fb7",
};

const dark: typeof light = {
  surface: "#0a0f1f",
  surfaceRaised: "#131a30",
  surfaceSunken: "#060914",
  line: "#222b47",
  ink: "#eef2fb",
  inkMuted: "#9ba5c4",
  blue: "#8fa9ff",
  blueSoft: "#17234d",
  onBlue: "#0a0f1f",
  navy: "#0c1a4f",
  onNavy: "#f5f7fc",
  saffron: "#ffc400",
  saffronSoft: "#3a2f08",
  onSaffron: "#0e1633",
  danger: "#ff7a70",
  dangerSoft: "#3d1513",
  focus: "#8fa9ff",
};

export type DastrasColors = typeof light;
export const colors: Record<Scheme, DastrasColors> = { light, dark };

// Atlas threads: identical in both themes, only inside the fabric.
export const atlas = {
  deep: "#0c1a4f",
  blue: "#2350d8",
  sky: "#8fb2ff",
  white: "#f6f8ff",
};

export const fontFamily = {
  regular: "Onest-Regular",
  medium: "Onest-Medium",
  semibold: "Onest-SemiBold",
  bold: "Onest-Bold",
  brand: "Exo2-BlackItalic",
};

export const type = {
  wordmark: { fontFamily: fontFamily.brand, fontSize: 36, lineHeight: 36 },
  promo: { fontFamily: fontFamily.brand, fontSize: 22, lineHeight: 24 },
  h1: { fontFamily: fontFamily.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.56 },
  h2: { fontFamily: fontFamily.bold, fontSize: 21, lineHeight: 28, letterSpacing: -0.21 },
  h3: { fontFamily: fontFamily.semibold, fontSize: 17, lineHeight: 24 },
  bodyLg: { fontFamily: fontFamily.regular, fontSize: 17, lineHeight: 26 },
  body: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fontFamily.semibold, fontSize: 15, lineHeight: 22 },
  price: { fontFamily: fontFamily.bold, fontSize: 17, lineHeight: 22 },
  caption: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: fontFamily.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.12 },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof type;

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40 } as const;

export const radius = { xs: 8, sm: 12, md: 16, lg: 24, xl: 32, pill: 999 } as const;

export const opacityDisabled = 0.4;

export const shadow: Record<"card" | "float", Record<Scheme, ViewStyle>> = {
  card: {
    light: Platform.select<ViewStyle>({
      ios: { shadowColor: "#141414", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
      default: { elevation: 2, shadowColor: "#141414" },
    }),
    dark: Platform.select<ViewStyle>({
      ios: { shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
      default: { elevation: 2, shadowColor: "#000" },
    }),
  },
  float: {
    light: Platform.select<ViewStyle>({
      ios: { shadowColor: "#141414", shadowOpacity: 0.16, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
      default: { elevation: 10, shadowColor: "#141414" },
    }),
    dark: Platform.select<ViewStyle>({
      ios: { shadowColor: "#000", shadowOpacity: 0.55, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
      default: { elevation: 10, shadowColor: "#000" },
    }),
  },
};

// «1 250 сомонӣ»: thin space between thousands, then the currency word.
export function formatPrice(somoni: number, currency = "сомонӣ"): string {
  const rounded = Math.round((Number(somoni) || 0) * 100) / 100;
  const [int, frac] = rounded.toFixed(2).replace(/\.00$/, "").split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${grouped}${frac ? "," + frac : ""} ${currency}`;
}

// «4,2»: one decimal with a comma, as in prices and distances.
export function formatRating(value: number | string): string {
  return (Number(value) || 0).toFixed(1).replace(".", ",");
}

// «850 м» under a kilometre, «2,4 км» above; decimal comma as in prices.
export function formatDistance(km: number, units = { m: "м", km: "км" }): string {
  const value = Math.max(0, Number(km) || 0);
  if (value < 1) return `${Math.round(value * 1000)} ${units.m}`;
  return `${(Math.round(value * 10) / 10).toString().replace(".", ",")} ${units.km}`;
}
