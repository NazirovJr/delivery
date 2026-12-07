import { View, type ViewProps } from "react-native";

import { useThemeColor } from "@/lib/hooks/useThemeColor";

export type ThemedViewProps = ViewProps & {
  lightColor?: string;
  darkColor?: string;
};

export function ThemedView({
  style,
  lightColor,
  darkColor,
  ...otherProps
}: ThemedViewProps) {
  const backgroundColor = useThemeColor(
    { light: lightColor, dark: darkColor },
    // @ts-expect-error 'background' is not a key of Colors (template leftover)
    "background",
  );

  return <View style={[{ backgroundColor }, style]} {...otherProps} />;
}
