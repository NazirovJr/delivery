import {
  ApolloClient,
  InMemoryCache,
  NormalizedCacheObject,
  Observable,
} from "@apollo/client";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createApolloClient, createSecureTokenStorage } from "@dastras/core";
import { router } from "expo-router";
import { Subscription } from "zen-observable-ts";

import { StoreEnvironment } from "@/environment";
import PublicAccessTokenService, {
  STORE_PUBLIC_ACCESS_USER_AGENT,
} from "../services/public-access-token.service";
import { removeItem } from "../services";

interface ApolloSetupOptions {
  environment: StoreEnvironment;
  tokenKey: string;
  refreshTokenKey: string;
  storeIdKey: string;
}

const setupApollo = ({
  environment,
  tokenKey,
  refreshTokenKey,
  storeIdKey,
}: ApolloSetupOptions) => {
  const { GRAPHQL_URL, WS_GRAPHQL_URL, PUBLIC_ACCESS_REQUIRED } = environment;

  const runtime = createApolloClient({
    httpUri: GRAPHQL_URL,
    wsUri: WS_GRAPHQL_URL,
    tokens: createSecureTokenStorage({ accessKey: tokenKey, refreshKey: refreshTokenKey }),
    lockKey: tokenKey,
    getLanguage: async () => (await AsyncStorage.getItem("lang")) || "ru",
    cache: new InMemoryCache(),
    persist: { storage: AsyncStorage, key: `apollo-cache:store:${tokenKey}` },
    extraHeaders: async ({ operation }) => {
      const headers: Record<string, string> = { "user-agent": STORE_PUBLIC_ACCESS_USER_AGENT };
      // Without an operation these are the session refresh and socket headers. Waiting for the public
      // token there deadlocks: its own request waits in the auth link for that very refresh.
      if (PUBLIC_ACCESS_REQUIRED && operation && !operation.getContext().headers?.["x-skip-public-auth"]) {
        let publicToken: string | null = null;
        try {
          publicToken = await PublicAccessTokenService.getToken(runtime.client);
        } catch {
          publicToken = null;
        }
        headers.nonce = PublicAccessTokenService.getNonce() || "";
        headers["bop-auth"] = publicToken ? `Bearer ${publicToken}` : "";
      }
      return headers;
    },
    // A request without a user token that the gateway refused: mint a new public proof, replay once.
    onOtherError: ({ graphQLErrors, operation, forward }) => {
      const context = operation.getContext();
      const hadUserAuthorization = Boolean(context.headers?.authorization);
      const skippedPublicAuth = Boolean(context.headers?.["x-skip-public-auth"]);
      const hasPublicProofFailure =
        PUBLIC_ACCESS_REQUIRED &&
        !hadUserAuthorization &&
        !skippedPublicAuth &&
        (graphQLErrors || []).some((error) => {
          const message = error.message.toLowerCase();
          return (
            ["TOKEN_EXPIRED", "INVALID_TOKEN", "UNAUTHENTICATED"].includes(String(error.extensions?.code)) ||
            message.includes("public proof") ||
            message.includes("fingerprint") ||
            message.includes("invalid token") ||
            message.includes("unauthorized")
          );
        });
      if (!hasPublicProofFailure || context.hasRetriedPublicProof) return;
      operation.setContext({ hasRetriedPublicProof: true });

      return new Observable((observer) => {
        let retrySubscription: Subscription | undefined;
        void PublicAccessTokenService.reset(runtime.client)
          .then(() => {
            retrySubscription = forward(operation).subscribe({
              next: observer.next.bind(observer),
              error: observer.error.bind(observer),
              complete: observer.complete.bind(observer),
            });
          })
          .catch(observer.error.bind(observer));
        return () => retrySubscription?.unsubscribe();
      });
    },
    onSessionExpired: async () => {
      await removeItem(storeIdKey);
      router.replace("/(un-protected)/login");
    },
  });

  return Object.assign(runtime.client, { disposeModeClient: runtime.dispose, cacheRestored: runtime.restored });
};

export const disposeApollo = (
  client: ApolloClient<NormalizedCacheObject> & {
    disposeModeClient?: () => void;
  },
) => {
  client.disposeModeClient?.();
  void client.clearStore();
};

export default setupApollo;
