import {
  ApolloClient,
  ApolloLink,
  createHttpLink,
  InMemoryCache,
  NormalizedCacheObject,
  Observable,
  split,
} from "@apollo/client";
import { onError } from "@apollo/client/link/error";
import { WebSocketLink } from "@apollo/client/link/ws";
import { getMainDefinition } from "@apollo/client/utilities";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { Subscription } from "zen-observable-ts";

import { GRAPHQL_URL, WS_GRAPHQL_URL } from "@/environment";
import { isExpiredJwt } from "@/lib/utils/jwt";

export const TOKEN_KEY = "office_token";

let isAuthRedirecting = false;

let onSessionExpired: (() => void) | null = null;
let socketClient: { close: (forced?: boolean, byUser?: boolean) => void } | null = null;

export const setOnSessionExpired = (cb: (() => void) | null) => {
  onSessionExpired = cb;
};
export const closeSocket = () => socketClient?.close(true, true);

async function handleInvalidSession() {
  if (isAuthRedirecting) return;
  isAuthRedirecting = true;
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    closeSocket();
    onSessionExpired?.();
    router.replace("/login");
  } finally {
    setTimeout(() => {
      isAuthRedirecting = false;
    }, 1000);
  }
}

const authHeaders = async () => {
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  const locale = (await AsyncStorage.getItem("lang")) || "ru";
  return {
    expired: isExpiredJwt(token),
    headers: {
      authorization: token ? `Bearer ${token}` : "",
      "x-platform": Platform.OS,
      "accept-language": locale,
    } as Record<string, string>,
  };
};

const setupApollo = () => {
  const httpLink = createHttpLink({ uri: GRAPHQL_URL });

  // connectionParams run on every (re)connect, so a fresh token is always sent.
  const wsLink = new WebSocketLink({
    uri: WS_GRAPHQL_URL,
    options: {
      reconnect: true,
      lazy: true,
      timeout: 30000,
      connectionParams: async () => {
        const { expired, headers } = await authHeaders();
        if (expired) {
          await handleInvalidSession();
          return { ...headers, authorization: "" };
        }
        return headers;
      },
    },
  });

  const requestLink = new ApolloLink(
    (operation, forward) =>
      new Observable((observer) => {
        let handle: Subscription;
        authHeaders()
          .then(async ({ expired, headers }) => {
            if (expired) {
              await handleInvalidSession();
              throw new Error("Session expired");
            }
            operation.setContext({ headers: { ...headers, ...operation.getContext().headers } });
            handle = forward(operation).subscribe({
              next: observer.next.bind(observer),
              error: observer.error.bind(observer),
              complete: observer.complete.bind(observer),
            });
          })
          .catch(observer.error.bind(observer));
        return () => handle?.unsubscribe();
      }),
  );

  const errorLink = onError(({ graphQLErrors, networkError, operation }) => {
    const invalid = (graphQLErrors || []).some((e) =>
      ["TOKEN_EXPIRED", "INVALID_TOKEN", "UNAUTHENTICATED"].includes(String(e.extensions?.code)),
    );
    const unauthorized = !!networkError && "statusCode" in networkError && networkError.statusCode === 401;
    // The login mutation goes out without a token; its own errors are shown on the form.
    if (operation.getContext().headers?.authorization && (invalid || unauthorized)) {
      void handleInvalidSession();
    }
  });

  const terminatingLink = split(
    ({ query }) => {
      const def = getMainDefinition(query);
      return def.kind === "OperationDefinition" && def.operation === "subscription";
    },
    wsLink,
    httpLink,
  );

  const client: ApolloClient<NormalizedCacheObject> = new ApolloClient({
    link: ApolloLink.from([errorLink, requestLink, terminatingLink]),
    cache: new InMemoryCache(),
  });

  socketClient = (wsLink as unknown as { subscriptionClient: NonNullable<typeof socketClient> }).subscriptionClient;
  return client;
};

export default setupApollo;
