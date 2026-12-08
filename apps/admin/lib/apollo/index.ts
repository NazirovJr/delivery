import { InMemoryCache } from "@apollo/client";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createApolloClient, createSecureTokenStorage } from "@dastras/core";
import { router } from "expo-router";

import { GRAPHQL_URL, WS_GRAPHQL_URL } from "@/environment";

export const TOKEN_KEY = "office_token";
export const tokens = createSecureTokenStorage({ accessKey: TOKEN_KEY, refreshKey: "office_refresh_token" });

let onSessionExpired: (() => void) | null = null;
let closeSocketNow: (() => void) | null = null;
let current: ReturnType<typeof createApolloClient> | null = null;

export const setOnSessionExpired = (cb: (() => void) | null) => {
  onSessionExpired = cb;
};
export const closeSocket = () => closeSocketNow?.();
export const getSession = () => current!.session;

const setupApollo = () => {
  const runtime = createApolloClient({
    httpUri: GRAPHQL_URL,
    wsUri: WS_GRAPHQL_URL,
    tokens,
    getLanguage: async () => (await AsyncStorage.getItem("lang")) || "ru",
    cache: new InMemoryCache(),
    onSessionExpired: () => {
      runtime.closeSocket();
      onSessionExpired?.();
      router.replace("/login");
    },
  });
  closeSocketNow = runtime.closeSocket;
  current = runtime;
  return runtime;
};

export default setupApollo;
