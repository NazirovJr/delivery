import { InMemoryCache, type FieldPolicy, type Reference } from "@apollo/client";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createApolloClient, createSecureTokenStorage } from "@dastras/core";
import { router } from "expo-router";

import { GRAPHQL_URL, WS_GRAPHQL_URL } from "@/environment";

// Offset paging: a page after the first is appended (without repeats), the first page replaces the list.
const paged = (keyArgs: string[]): FieldPolicy<readonly Reference[]> => ({
  keyArgs,
  merge(existing = [], incoming, { args, readField }) {
    if (!args?.offset) return incoming;
    const seen = new Set(existing.map((r) => readField("_id", r)));
    return [...existing, ...incoming.filter((r) => !seen.has(readField("_id", r)))];
  },
});

export const createCache = () =>
  new InMemoryCache({
    typePolicies: {
      Query: {
        fields: {
          officeOrders: paged(["queue"]),
          officeRiders: paged(["search", "onlineOnly", "limit"]),
          officeMerchants: paged(["search"]),
          officeComplaints: paged(["status", "limit"]),
          officeRatings: paged(["target", "maxStars"]),
        },
      },
    },
  });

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
    cache: createCache(),
    persist: { storage: AsyncStorage, key: "apollo-cache:admin" },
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
