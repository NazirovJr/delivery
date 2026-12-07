import { fontFamily, useDastras } from "@/lib/ui/dastras";
// Expo
import { Stack } from "expo-router";

export default function ProfileLayout() {
  // Hooks
  const { c } = useDastras();
  return (
    <Stack
      screenOptions={{
        headerStyle: {
          backgroundColor: c.surface,
        },
        headerTitleStyle: { color: c.ink, fontFamily: fontFamily.semibold, fontSize: 17 },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: c.surface },
        headerShown: false,
        headerBackButtonMenuEnabled: true,
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          headerBackButtonMenuEnabled: true,
        }}
      />
    </Stack>
  );
}
