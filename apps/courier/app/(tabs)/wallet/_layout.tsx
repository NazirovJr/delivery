// Expo
import { fontFamily, useDastras } from "@/lib/ui/dastras";
import { Stack } from "expo-router";

// Hooks
import { useTranslation } from "react-i18next";
import { View } from "react-native";

export default function StackLayout() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  return (
    // The native header already pads for the status bar.
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <Stack>
        <Stack.Screen
          name="index"
          options={{
            headerShown: true,
            headerTitle: t("Wallet"),
            headerTitleAlign: "center",
            headerShadowVisible: false,
            headerTintColor: c.ink,
            headerStyle: { backgroundColor: c.surface },
            headerTitleStyle: { color: c.ink, fontFamily: fontFamily.semibold },
            contentStyle: { backgroundColor: c.surface },
            headerBackTitle: t("Wallet"),
          }}
        />
        <Stack.Screen
          name="(routes)/success"
          options={{ headerShown: false }}
        />
      </Stack>
    </View>
  );
}
