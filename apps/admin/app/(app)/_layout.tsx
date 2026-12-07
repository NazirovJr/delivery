import { Redirect, Stack } from "expo-router";

import { useAuth } from "@/lib/context/auth";
import { useDastras } from "@/lib/ui/dastras";

export default function AppLayout() {
  const { status } = useAuth();
  const { c } = useDastras();
  if (status === "loading") return null;
  if (status !== "in") return <Redirect href="/login" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.surface } }} />;
}
