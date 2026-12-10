import { Stack } from "expo-router";

// A folder without a layout is registered as "<folder>/index", which the drawer cannot title.
export default function Layout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
    </Stack>
  );
}
