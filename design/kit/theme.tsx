import React, { createContext, ReactNode, useContext, useMemo } from "react";
import { StyleProp, Text, TextProps, TextStyle } from "react-native";
import { shadow } from "./format";
import { colors, DastrasColors, Scheme, type, TypeVariant } from "./tokens";

type Theme = { scheme: Scheme; c: DastrasColors; shadow: { card: object; float: object } };

const make = (scheme: Scheme): Theme => ({
  scheme,
  c: colors[scheme],
  shadow: { card: shadow.card[scheme], float: shadow.float[scheme] },
});

const ThemeCtx = createContext<Theme>(make("light"));

// Each app binds its own light/dark state here once, at the root.
export function DastrasThemeProvider({ scheme, children }: { scheme: Scheme; children: ReactNode }) {
  const value = useMemo(() => make(scheme === "dark" ? "dark" : "light"), [scheme]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export const useDastras = () => useContext(ThemeCtx);

export type DTextProps = TextProps & {
  variant?: TypeVariant;
  color?: keyof DastrasColors | string;
  align?: TextStyle["textAlign"];
  style?: StyleProp<TextStyle>;
};

export function DText({ variant = "body", color = "ink", align, style, ...rest }: DTextProps) {
  const { c } = useDastras();
  const resolved = (c as Record<string, string>)[color] ?? color;
  return <Text {...rest} style={[type[variant], { color: resolved, textAlign: align }, style]} />;
}
