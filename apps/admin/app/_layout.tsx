import { ApolloProvider } from "@apollo/client";
import { useFonts } from "expo-font";
import { Slot } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { i18nReady } from "@/i18next";
import setupApollo from "@/lib/apollo";
import { AuthProvider } from "@/lib/context/auth";
import { DastrasThemeProvider, dastrasFonts, useDastras } from "@/lib/ui/dastras";

import "../global.css";

SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const { scheme } = useDastras();
  const client = useMemo(() => setupApollo(), []);
  const [fontsLoaded] = useFonts(dastrasFonts);
  const [i18nLoaded, setI18nLoaded] = useState(false);

  useEffect(() => {
    i18nReady.then(() => setI18nLoaded(true));
  }, []);

  const ready = fontsLoaded && i18nLoaded;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;
  return (
    <ApolloProvider client={client}>
      <AuthProvider>
        <StatusBar style={scheme === "dark" ? "light" : "dark"} />
        <Slot />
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
