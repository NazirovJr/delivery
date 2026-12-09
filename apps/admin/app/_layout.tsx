import { ApolloProvider } from "@apollo/client";
import { OfflineBanner } from "@dastras/core";
import { useFonts } from "expo-font";
import { ErrorBoundaryProps, Slot } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { i18nReady } from "@/i18next";
import setupApollo from "@/lib/apollo";
import { AuthProvider } from "@/lib/context/auth";
import { AppErrorScreen } from "@/lib/ui/AppErrorScreen";
import { DastrasThemeProvider, dastrasFonts, useDastras } from "@/lib/ui/dastras";
import { initMonitoring } from "@/lib/utils/monitoring";

import "../global.css";

initMonitoring();
SplashScreen.preventAutoHideAsync().catch(() => {});

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <AppErrorScreen error={error} retry={retry} />;
}

function Root() {
  const { scheme } = useDastras();
  const { t } = useTranslation();
  const runtime = useMemo(() => setupApollo(), []);
  const client = runtime.client;
  const [fontsLoaded] = useFonts(dastrasFonts);
  const [i18nLoaded, setI18nLoaded] = useState(false);
  const [cacheReady, setCacheReady] = useState(false);

  useEffect(() => {
    runtime.restored.then(() => setCacheReady(true));
  }, [runtime]);

  useEffect(() => {
    i18nReady.then(() => setI18nLoaded(true));
  }, []);

  const ready = fontsLoaded && i18nLoaded && cacheReady;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;
  return (
    <ApolloProvider client={client}>
      <AuthProvider>
        <StatusBar style={scheme === "dark" ? "light" : "dark"} />
        <Slot />
        <OfflineBanner label={t("common.offline")} />
      </AuthProvider>
    </ApolloProvider>
  );
}

export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <DastrasThemeProvider scheme={scheme === "dark" ? "dark" : "light"}>
          <Root />
        </DastrasThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
