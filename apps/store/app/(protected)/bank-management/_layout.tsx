import { fontFamily, useDastras } from "@/lib/ui/dastras";
import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

export default function Layout() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerTitleAlign: "center",
        headerTintColor: c.ink,
        headerTitleStyle: { color: c.ink, fontFamily: fontFamily.semibold, fontSize: 17 },
        contentStyle: { backgroundColor: c.surface },
        headerStyle: { backgroundColor: c.surface },
        headerShown: true,
      }}
    >
      <Stack.Screen
        name="index" // This is the name of the page and must match the url from root
        options={{
          title: t("Bank Management"),
        }}
      />
    </Stack>
  );
}
