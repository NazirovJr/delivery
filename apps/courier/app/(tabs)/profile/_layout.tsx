import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { fontFamily, useDastras } from "@/lib/ui/dastras";

export default function ProfileLayout() {
  const { t } = useTranslation();
  const { c } = useDastras();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: c.surface },
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          headerShown: true,
          headerTitleAlign: "center",
          headerTitle: t("Profile"),
          headerTitleStyle: { color: c.ink, fontFamily: fontFamily.semibold, fontSize: 17 },
          headerStyle: { backgroundColor: c.surface },
        }}
      />
    </Stack>
  );
}
