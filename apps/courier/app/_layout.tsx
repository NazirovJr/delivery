/* eslint-disable @typescript-eslint/no-require-imports */
// Polyfill global.crypto.getRandomValues early so secure random is available
// app-wide (e.g. device nonce generation). Must be imported before first use.
import "react-native-get-random-values";
import { useFonts } from "expo-font";
import { StartScreen, dastrasFonts, useDastras } from "@/lib/ui/dastras";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import "react-native-reanimated";
import * as Sentry from "@sentry/react-native";

import FlashMessage from "react-native-flash-message";

// Service
import setupApollo from "@/lib/apollo";
import { initSentry } from "@/lib/utils/service";

// Providers
import { AuthProvider } from "@/lib/context/global/auth.context";
import { LocationProvider } from "@/lib/context/global/location.context";
import { NewOrderBeep } from "@/lib/context/global/sound.context";
import { UserProvider } from "@/lib/context/global/user.context";
import { ChatNotificationProvider } from "@/lib/context/global/chat-notification.context";
import { ApolloProvider } from "@apollo/client";

// Locale
import "@/i18next";

// Style
import AppThemeProvidor from "@/lib/context/global/theme.context";
import RootStackLayout from "@/lib/ui/layouts/root-layout";
import ErrorBoundary from "@/lib/ui/useable-components/error-boundary";
import { LocationPermissionComp } from "@/lib/ui/useable-components";
import UnavailableStatus from "@/lib/ui/useable-components/unavailable-status";
import { requestMediaLibraryPermissionsAsync } from "expo-image-picker";
import { useEffect, useState } from "react";

import "../global.css";

function OfflineNotice() {
  const { t } = useTranslation();
  return <OfflineBanner label={t("No connection")} />;
}

function ThemedStatusBar() {
  const { scheme } = useDastras();
  return <StatusBar style={scheme === "dark" ? "light" : "dark"} />;
}
import PublicAccessTokenService from "@/lib/services/public-access-token.service";
import {
  RiderModeProvider,
  useRiderMode,
} from "@/lib/context/global/rider-mode.context";
import getEnvVars from "@/environment";
import { useMemo } from "react";
import { OfflineBanner, logger } from "@dastras/core";
import { useTranslation } from "react-i18next";

initSentry();

// The native splash stays until StartScreen is drawn over the app.
SplashScreen.preventAutoHideAsync().catch(() => {});
const hideNativeSplash = () => void SplashScreen.hideAsync().catch(() => {});

function ModeAwareApp({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { mode, modeReady, riderIdKey, tokenKey, refreshTokenKey } = useRiderMode();
  const [isPublicTokenReady, setIsPublicTokenReady] = useState(false);
  const environment = useMemo(() => getEnvVars(mode), [mode]);
  const runtime = useMemo(
    () => setupApollo({ environment, riderIdKey, tokenKey, refreshTokenKey }),
    [environment, riderIdKey, tokenKey, refreshTokenKey],
  );
  const { client } = runtime;
  const [cacheReady, setCacheReady] = useState(false);

  useEffect(() => {
    setCacheReady(false);
    // A broken cache restore must not keep the app on the splash forever: start with a cold cache.
    runtime.restored
      .catch((error) => logger.error("Apollo cache restore failed:", error))
      .then(() => setCacheReady(true));
  }, [runtime]);

  useEffect(() => {
    setIsPublicTokenReady(false);
    if (!modeReady) return;

    if (!environment.PUBLIC_ACCESS_REQUIRED) {
      PublicAccessTokenService.pause();
      setIsPublicTokenReady(true);
      return;
    }

    PublicAccessTokenService.initialize(client, `${mode}:${environment.GRAPHQL_URL}`)
      .then(() => setIsPublicTokenReady(true))
      .catch((error) => {
        if (__DEV__) {
          logger.error("Public auth initialization failed:", error);
        }
        setIsPublicTokenReady(true);
      });

    return () => PublicAccessTokenService.pause();
  }, [client, environment.GRAPHQL_URL, environment.PUBLIC_ACCESS_REQUIRED, mode, modeReady]);

  useEffect(() => {
    return () => runtime.dispose();
  }, [runtime]);

  const appReady = fontsLoaded && modeReady && isPublicTokenReady && cacheReady;

  return (
    <StartScreen ready={appReady} onShown={hideNativeSplash}>
      {appReady ? (
        <ApolloProvider client={client} key={mode}>
          <AuthProvider client={client}>
            <UserProvider>
              <ChatNotificationProvider>
                <LocationProvider>
                  <LocationPermissionComp>
                    <ErrorBoundary scope="root">
                      <RootStackLayout />
                    </ErrorBoundary>
                    <UnavailableStatus />
                  </LocationPermissionComp>
                  <ErrorBoundary scope="new-order-beep" fallback={null}>
                    <NewOrderBeep />
                  </ErrorBoundary>
                  <OfflineNotice />
                  <ThemedStatusBar />
                  <FlashMessage position="bottom" />
                </LocationProvider>
              </ChatNotificationProvider>
            </UserProvider>
          </AuthProvider>
        </ApolloProvider>
      ) : null}
    </StartScreen>
  );
}

function RootLayout() {
  const [loaded] = useFonts(dastrasFonts);

  useEffect(() => {
    void requestMediaLibraryPermissionsAsync();
  }, []);

  useEffect(() => {
    const previousHandler = ErrorUtils.getGlobalHandler?.();
    ErrorUtils.setGlobalHandler((error, isFatal) => {
      logger.error("Global Error Caught:", error);
      Sentry.captureException(error);
      previousHandler?.(error, isFatal);
    });

    return () => {
      if (previousHandler) ErrorUtils.setGlobalHandler(previousHandler);
    };
  }, []);

  return (
    <RiderModeProvider>
      <AppThemeProvidor>
        <ModeAwareApp fontsLoaded={loaded} />
      </AppThemeProvidor>
    </RiderModeProvider>
  );
}

export default Sentry.wrap(RootLayout);
