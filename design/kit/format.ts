import { Platform, ViewStyle } from "react-native";
import { Scheme } from "./tokens";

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
export function formatDistance(km: number, units: { m: string; km: string }): string {
  const value = Math.max(0, Number(km) || 0);
  if (value < 1) return `${Math.round(value * 1000)} ${units.m}`;
  return `${(Math.round(value * 10) / 10).toString().replace(".", ",")} ${units.km}`;
}
