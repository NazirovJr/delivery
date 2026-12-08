import {
  ApolloClient,
  ApolloLink,
  createHttpLink,
  DefaultOptions,
  FetchResult,
  NormalizedCacheObject,
  Observable,
  Operation,
  split,
} from "@apollo/client";
import { ErrorResponse, onError } from "@apollo/client/link/error";
import { RetryLink } from "@apollo/client/link/retry";
import { WebSocketLink } from "@apollo/client/link/ws";
import { getMainDefinition } from "@apollo/client/utilities";
import type { GraphQLFormattedError } from "graphql";
import { Platform } from "react-native";
import { SubscriptionClient } from "subscriptions-transport-ws";

import { logger } from "../logger";
import { AuthSession, createAuthSession, isSessionErrorCode } from "./session";
import type { TokenStorage } from "./tokens";

type Headers = Record<string, string>;
type MaybePromise<T> = T | Promise<T>;

export interface CreateApolloClientOptions {
  httpUri: string;
  wsUri: string;
  tokens: TokenStorage;
  getLanguage: () => MaybePromise<string>;
  // Called once the session is over (refresh refused, or no way to refresh): show the login screen.
  // The tokens are already cleared; drop app-specific keys (user id...) here.
  onSessionExpired: () => void | Promise<void>;
  cache: ApolloClient<NormalizedCacheObject>["cache"];
  // Extra headers per request (user-agent, public-access proof). `operation` is undefined for the websocket
  // handshake and the refresh request.
  extraHeaders?: (info: { operation?: Operation; anonymous: boolean }) => MaybePromise<Headers | undefined>;
  // Operations that go out without the user's token (e.g. password reset).
  isAnonymousOperation?: (operation: Operation) => boolean;
  // Overrides which GraphQL error means "this session is rejected" (default: UNAUTHENTICATED / TOKEN_EXPIRED / INVALID_TOKEN).
  isSessionError?: (error: GraphQLFormattedError, operation: Operation) => boolean;
  // Errors that are not a rejected session (public-access proof...): return an observable to retry the operation.
  onOtherError?: (response: ErrorResponse) => Observable<FetchResult> | void;
  defaultOptions?: DefaultOptions;
  queryTimeoutMs?: number;
  mutationTimeoutMs?: number;
  // The default fetch is resolved at call time, so tests can replace it.
  fetch?: typeof fetch;
  WebSocketImpl?: unknown;
  // Same key = same refresh token: sessions that share it share one in-flight exchange (see AuthSession).
  lockKey?: string;
}

export interface ApolloRuntime {
  client: ApolloClient<NormalizedCacheObject>;
  session: AuthSession;
  // Reopens the socket (fresh token, same subscriptions).
  reconnectSocket: () => void;
  // Closes the socket (lazy: it reopens on the next subscription).
  closeSocket: () => void;
  // Closes the socket for good and stops the client; the cache is left alone.
  dispose: () => void;
}

const QUERY_TIMEOUT_MS = 15_000;
const MUTATION_TIMEOUT_MS = 30_000;
const SOCKET_READY_WAIT_MS = 15_000;
const WS_OPEN = 1;

const operationType = (operation: Operation) => {
  const def = getMainDefinition(operation.query);
  return def.kind === "OperationDefinition" ? def.operation : undefined;
};

// React Native's Android HTTP client has no read timeout: a request on a connection the network silently
// dropped would hang for minutes. Bound every request.
const createTimeoutLink = (queryMs: number, mutationMs: number) =>
  new ApolloLink((operation, forward) => {
    if (typeof AbortController === "undefined") return forward(operation);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), operationType(operation) === "mutation" ? mutationMs : queryMs);
    operation.setContext(({ fetchOptions = {} }) => ({ fetchOptions: { ...fetchOptions, signal: controller.signal } }));
    return new Observable((observer) => {
      const handle = forward(operation).subscribe({
        next: (value) => observer.next(value),
        error: (error) => {
          clearTimeout(timer);
          observer.error(error);
        },
        complete: () => {
          clearTimeout(timer);
          observer.complete();
        },
      });
      return () => {
        clearTimeout(timer);
        handle.unsubscribe();
      };
    });
  });

const statusOf = (error: unknown): number | undefined => {
  const e = error as { statusCode?: number; response?: { status?: number } } | null | undefined;
  return e?.statusCode ?? e?.response?.status;
};

export const createApolloClient = (options: CreateApolloClientOptions): ApolloRuntime => {
  const { getLanguage, extraHeaders, isAnonymousOperation } = options;
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  const baseHeaders = async (operation: Operation | undefined, anonymous: boolean): Promise<Headers> => ({
    "x-platform": Platform.OS,
    "accept-language": await getLanguage(),
    ...(await extraHeaders?.({ operation, anonymous })),
  });

  const session = createAuthSession({
    tokens: options.tokens,
    httpUri: options.httpUri,
    fetch: doFetch,
    lockKey: options.lockKey,
    requestHeaders: () => baseHeaders(undefined, true),
    onSessionExpired: debounced(options.onSessionExpired),
  });

  const authLink = new ApolloLink(
    (operation, forward) =>
      new Observable((observer) => {
        let handle: { unsubscribe(): void } | undefined;
        let closed = false;
        void (async () => {
          const anonymous = isAnonymousOperation?.(operation) ?? false;
          const token = anonymous ? null : await session.getAccessToken();
          const headers = await baseHeaders(operation, anonymous);
          if (closed) return;
          // Headers the caller set on the operation win; remembered separately so a retry does not
          // mistake the headers computed on the first pass (old token) for the caller's.
          const own = operation.getContext().ownHeaders ?? operation.getContext().headers ?? {};
          // An explicit empty `authorization` (login) means: no session on this request.
          const sent = own.authorization === "" ? null : token;
          operation.setContext({
            authToken: sent,
            ownHeaders: own,
            headers: { ...headers, authorization: sent ? `Bearer ${sent}` : "", ...own },
          });
          handle = forward(operation).subscribe(observer);
        })().catch((error) => observer.error(error));
        return () => {
          closed = true;
          handle?.unsubscribe();
        };
      }),
  );

  const wsClient = new SubscriptionClient(
    options.wsUri,
    {
      reconnect: true,
      lazy: true,
      // The library backs off 100 ms .. 10 s with jitter between attempts.
      reconnectionAttempts: Infinity,
      timeout: 30_000,
      // Runs on every (re)connect, so the handshake always carries the current token.
      connectionParams: async () => {
        const token = await session.getAccessToken();
        return { ...(await baseHeaders(undefined, false)), authorization: token ? `Bearer ${token}` : "" };
      },
      connectionCallback: (error) => {
        if (error) logger.debug("WebSocket connection error");
      },
    },
    (options.WebSocketImpl ?? WebSocket) as typeof WebSocket,
  );
  const wsLink = new WebSocketLink(wsClient);

  const reconnectSocket = () => {
    // Not forced: the library resubscribes every live subscription after reconnecting.
    if (wsClient.status === WS_OPEN) wsClient.close(false, false);
  };
  session.onRefreshed(reconnectSocket);

  const waitForSocket = () =>
    new Promise<void>((resolve) => {
      if (wsClient.status === WS_OPEN) return resolve();
      const offs: (() => void)[] = [];
      const done = () => {
        offs.forEach((off) => off());
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, SOCKET_READY_WAIT_MS);
      offs.push(wsClient.onConnected(done) as () => void, wsClient.onReconnected(done) as () => void);
    });

  const isSessionError = options.isSessionError ?? ((e: GraphQLFormattedError) => isSessionErrorCode(e.extensions?.code));

  const errorLink = onError((response) => {
    const { graphQLErrors, networkError, operation, forward } = response;
    const failedToken = operation.getContext().authToken as string | null | undefined;
    const rejectedBy = (errors: readonly GraphQLFormattedError[] | undefined, error?: unknown) =>
      statusOf(error) === 401 || (errors ?? []).some((e) => isSessionError(e, operation));
    if (!failedToken || !rejectedBy(graphQLErrors, networkError)) return options.onOtherError?.(response);
    const isSubscription = operationType(operation) === "subscription";

    return new Observable<FetchResult>((observer) => {
      let handle: { unsubscribe(): void } | undefined;
      let closed = false;
      void (async () => {
        const result = await session.refresh(failedToken);
        if (closed) return;
        if (result !== "ok") {
          // Pass the original failure on: "expired" already sent the user to login, "unavailable" is offline.
          if (networkError) observer.error(networkError);
          else {
            if (response.response) observer.next(response.response as FetchResult);
            observer.complete();
          }
          return;
        }
        if (isSubscription) await waitForSocket();
        if (closed) return;
        // The retry is not seen by this error link again: rejected once more means the session is over.
        handle = forward(operation).subscribe({
          next: (value) => {
            if (rejectedBy(value.errors)) void session.expire();
            observer.next(value);
          },
          error: (error) => {
            if (statusOf(error) === 401) void session.expire();
            observer.error(error);
          },
          complete: () => observer.complete(),
        });
      })().catch((error) => observer.error(error));
      return () => {
        closed = true;
        handle?.unsubscribe();
      };
    });
  });

  const retryLink = new RetryLink({
    delay: { initial: 300, max: 2000, jitter: true },
    attempts: {
      max: 3,
      // Queries only: they are idempotent. A mutation (order, payment) is never replayed, and a rejected
      // token (4xx) is handled by the error link, not retried here.
      retryIf: (error, operation) => {
        const status = statusOf(error) ?? 0;
        return Boolean(error) && operationType(operation) === "query" && !(status >= 400 && status < 500);
      },
    },
  });

  const httpLink = createHttpLink({ uri: options.httpUri, fetch: doFetch });

  const client = new ApolloClient({
    cache: options.cache,
    defaultOptions: options.defaultOptions,
    link: ApolloLink.from([
      errorLink,
      authLink,
      split(
        ({ query }) => {
          const def = getMainDefinition(query);
          return def.kind === "OperationDefinition" && def.operation === "subscription";
        },
        wsLink,
        ApolloLink.from([
          retryLink,
          createTimeoutLink(options.queryTimeoutMs ?? QUERY_TIMEOUT_MS, options.mutationTimeoutMs ?? MUTATION_TIMEOUT_MS),
          httpLink,
        ]),
      ),
    ]),
  });
  runtimes.set(client, session);

  return {
    client,
    session,
    reconnectSocket,
    closeSocket: () => wsClient.close(true, true),
    dispose: () => {
      try {
        wsClient.close(true, true);
      } catch (error) {
        logger.warn("Failed to close the WebSocket", error);
      }
      client.stop();
    },
  };
};

const runtimes = new WeakMap<object, AuthSession>();

// The session behind a client, for login/logout code that only holds the client.
export const getAuthSession = (client: object): AuthSession => {
  const session = runtimes.get(client);
  if (!session) throw new Error("Client was not created by createApolloClient");
  return session;
};

// A burst of failing requests must show the login screen once.
function debounced(fn: () => void | Promise<void>, windowMs = 1000) {
  let busy = false;
  return async () => {
    if (busy) return;
    busy = true;
    try {
      await fn();
    } finally {
      setTimeout(() => {
        busy = false;
      }, windowMs);
    }
  };
}
