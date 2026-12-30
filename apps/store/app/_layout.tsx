/* eslint-disable @typescript-eslint/no-require-imports */
import { ApolloProvider } from "@apollo/client";
import { Slot } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import FlashMessage from "react-native-flash-message";
import "react-native-reanimated";

import { i18nReady } from "@/i18next";
import setupApollo, { disposeApollo } from "@/lib/apollo";
import { AuthProvider } from "@/lib/context/global/auth.context";
import { ConfigurationProvider } from "@/lib/context/global/configuration.context";
import InternetProvider from "@/lib/context/global/internet-provider";
import {
  StoreModeProvider,
  useStoreMode,
} from "@/lib/context/global/store-mode.context";
import { UserProvider } from "@/lib/context/global/user.context";
import AppThemeProvidor from "@/lib/context/theme.context";
import PublicAccessTokenService from "@/lib/services/public-access-token.service";
import UnavailableStatus from "@/lib/ui/useable-components/unavailable-status";
import { useFonts } from "expo-font";
import { StartScreen, dastrasFonts, useDastras } from "@/lib/ui/dastras";

import "../global.css";

// The native splash stays until StartScreen is drawn over the app.
SplashScreen.preventAutoHideAsync().catch(() => {});
const hideNativeSplash = () => void SplashScreen.hideAsync().catch(() => {});

function ModeAwareRootLayout() {
  const { c, scheme } = useDastras();
  const {
    environment,
    isModeReady,
    mode,
    refreshTokenKey,
    storeIdKey,
    tokenKey,
  } = useStoreMode();
  const [loaded] = useFonts({
    SpaceMono: require("../lib/assets/fonts/SpaceMono-Regular.ttf"),
    ...dastrasFonts,
  });
  const [isTokenReady, setIsTokenReady] = useState(false);
  const [cacheReady, setCacheReady] = useState(false);
  const [i18nLoaded, setI18nLoaded] = useState(false);

  useEffect(() => {
    void i18nReady.then(() => setI18nLoaded(true));
  }, []);

  const client = useMemo(
    () =>
      setupApollo({
        environment,
        tokenKey,
        refreshTokenKey,
        storeIdKey,
      }),
    [environment, refreshTokenKey, storeIdKey, tokenKey],
  );

  useEffect(() => {
    setCacheReady(false);
    void client.cacheRestored.then(() => setCacheReady(true));
  }, [client]);

  useEffect(() => {
    let mounted = true;
    setIsTokenReady(false);

    const initializePublicAccess = async () => {
      if (environment.PUBLIC_ACCESS_REQUIRED) {
        try {
          await PublicAccessTokenService.initialize(
            client,
            `${mode}:${environment.GRAPHQL_URL}`,
          );
        } catch {
          // Operations that require public access surface their own errors.
        }
      }
      if (mounted) setIsTokenReady(true);
    };

    void initializePublicAccess();
    return () => {
      mounted = false;
      if (environment.PUBLIC_ACCESS_REQUIRED) {
        PublicAccessTokenService.pause();
      }
      disposeApollo(client);
    };
  }, [
    client,
    environment.GRAPHQL_URL,
    environment.PUBLIC_ACCESS_REQUIRED,
    mode,
  ]);

  const appReady = loaded && i18nLoaded && isModeReady && isTokenReady && cacheReady;

  return (
    <StartScreen ready={appReady} onShown={hideNativeSplash}>
      {appReady ? (
        <ApolloProvider client={client} key={mode}>
          <InternetProvider>
            <AuthProvider client={client}>
              <ConfigurationProvider>
                <StatusBar
                  style={scheme === "dark" ? "light" : "dark"}
                  backgroundColor={c.surface ?? ""}
                />
                <UserProvider>
                  <UnavailableStatus />
                  <Slot />
                </UserProvider>
              </ConfigurationProvider>
            </AuthProvider>
          </InternetProvider>
          <FlashMessage position="center" />
        </ApolloProvider>
      ) : null}
    </StartScreen>
  );
}

function RootLayout() {
  return (
    <AppThemeProvidor>
      <StoreModeProvider>
        <ModeAwareRootLayout />
      </StoreModeProvider>
    </AppThemeProvidor>
  );
}

export default RootLayout;
