import { Stack } from "expo-router";

export default function ReviewsLayout() {
  return (
    <Stack screenOptions={{ headerShadowVisible: false, headerShown: false }}>
      <Stack.Screen name="index" />
    </Stack>
  );
}
