import { fontFamily, useDastras } from "@/lib/ui/dastras";
import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

export default function StackLayout() {
  // Hooks
  const { t } = useTranslation();
  const { c } = useDastras();
  return (
    <Stack
      screenOptions={{
        headerStyle: {
          backgroundColor: c.surface,
        },
        headerTitleStyle: {
          color: c.ink,
          fontFamily: fontFamily.semibold,
          fontSize: 17,
        },
        headerTitleAlign: "center",
        headerShadowVisible: false,
        contentStyle: { backgroundColor: c.surface },
      }}
    >
      <Stack.Screen
        name="index"
        options={{ headerShown: true, headerTitle: t("Wallet") }}
      />
      <Stack.Screen
        name="(routes)/success"
        options={{ headerShown: false }}
      />
    </Stack>
  );
}
