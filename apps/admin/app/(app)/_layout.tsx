import { ErrorBoundaryProps, Redirect, Stack } from "expo-router";

import { useAuth } from "@/lib/context/auth";
import { AppErrorScreen } from "@/lib/ui/AppErrorScreen";
import { useDastras } from "@/lib/ui/dastras";

// Keeps the providers alive: a crashing screen does not take the session down.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <AppErrorScreen error={error} retry={retry} />;
}

export default function AppLayout() {
  const { status } = useAuth();
  const { c } = useDastras();
  if (status === "loading") return null;
  if (status !== "in") return <Redirect href="/login" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.surface } }} />;
}
