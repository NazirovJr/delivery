import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { fontFamily, useDastras } from "@/lib/ui/dastras";

export default function OrderDetailLayout() {
  const { t } = useTranslation();
  const { c } = useDastras();

  return (
    <Stack
      screenOptions={{
        headerBackButtonDisplayMode: "generic",
        headerShadowVisible: false,
        headerTitleAlign: "center",
        headerTintColor: c.ink,
        headerTitleStyle: { color: c.ink, fontFamily: fontFamily.semibold, fontSize: 17 },
        headerStyle: { backgroundColor: c.surface },
        contentStyle: { backgroundColor: c.surface },
      }}
    >
      <Stack.Screen name="index" options={{ title: t("Order Details") }} />
    </Stack>
  );
}
