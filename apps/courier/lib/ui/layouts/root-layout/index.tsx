import { Stack } from "expo-router";

import { fontFamily, useDastras } from "@/lib/ui/dastras";

export default function RootStackLayout() {
  const { c } = useDastras();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerTintColor: c.ink,
        headerTitleStyle: { color: c.ink, fontFamily: fontFamily.semibold },
      }}
      initialRouteName="(tabs)"
    >
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="+not-found" />
      <Stack.Screen name="order-detail" />
      <Stack.Screen name="chat" options={{ headerShown: false }} />
    </Stack>
  );
}
