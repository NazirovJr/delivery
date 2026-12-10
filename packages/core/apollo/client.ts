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
import { GraphQLWsLink } from "@apollo/client/link/subscriptions";
import { getMainDefinition } from "@apollo/client/utilities";
import type { GraphQLFormattedError } from "graphql";
import { AppState, Platform } from "react-native";
import { createClient } from "graphql-ws";

import { logger } from "../logger";
import { configureReachability } from "../net/reachability";
import { createCachePersistor, PersistOptions, startAutoSave } from "./persist";
import { createReconnectRefetcher } from "./reconnect";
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
  // After the socket reconnects on its own (not the first connect, not our token-rotation reconnect).
  // Default: refetch the active queries, so what happened during the gap shows up.
  onReconnected?: (client: ApolloClient<NormalizedCacheObject>) => Promise<unknown> | void;
  // Keeps the cache on disk across restarts. The record is dropped on clearStore/resetStore and when the session
  // expires. Unless defaultOptions say otherwise, watched queries then use cache-and-network, so restored data
  // is shown at once and refreshed from the network.
  persist?: PersistOptions;
}

export interface ApolloRuntime {
  client: ApolloClient<NormalizedCacheObject>;
  session: AuthSession;
  // Drops the socket and opens a new one with the current token; live subscriptions resume on it.
  reconnectSocket: () => void;
  // Ends the socket and its subscriptions quietly (logout); the next subscription opens a new one.
  closeSocket: () => void;
  // Settles once the persisted cache is back in (or there is none, or the disk was slow); wait for it before the
  // first query. Never rejects.
  restored: Promise<void>;
  // Closes the socket for good and stops the client; the cache is left alone.
  dispose: () => void;
}

const QUERY_TIMEOUT_MS = 15_000;
const MUTATION_TIMEOUT_MS = 30_000;
const WS_BACKOFF_BASE_MS = 500;
const WS_BACKOFF_MAX_MS = 30_000;
const WS_KEEP_ALIVE_MS = 25_000;
const WS_ACK_TIMEOUT_MS = 15_000;
// Close codes of the graphql-transport-ws protocol: the server refused the token in connection_init.
const WS_UNAUTHORIZED = 4401;
const WS_FORBIDDEN = 4403;

// Exponential backoff with a cap and 50..100% jitter; the first retry comes after ~0.5 s.
export const wsBackoffMs = (retries: number, random = Math.random) => {
  const cap = Math.min(WS_BACKOFF_MAX_MS, WS_BACKOFF_BASE_MS * 2 ** Math.min(retries, 16));
  return Math.round(cap / 2 + (random() * cap) / 2);
};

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
  configureReachability(options.httpUri);
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  const baseHeaders = async (operation: Operation | undefined, anonymous: boolean): Promise<Headers> => ({
    "x-platform": Platform.OS,
    "accept-language": await getLanguage(),
    ...(await extraHeaders?.({ operation, anonymous })),
  });

  const persistor = options.persist && createCachePersistor(options.cache, options.persist);

  const session = createAuthSession({
    tokens: options.tokens,
    httpUri: options.httpUri,
    fetch: doFetch,
    lockKey: options.lockKey,
    requestHeaders: () => baseHeaders(undefined, true),
    onSessionExpired: debounced(async () => {
      await persistor?.clear();
      await options.onSessionExpired();
    }),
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

  // `rejected` is the token the server refused with 4401/4403; the next handshake refreshes before reusing it.
  let rejected: string | null = null;
  let lastSent: string | null = null;
  let handshaking = 0;
  let ending = false;
  const reconnected = createReconnectRefetcher(async () => {
    if (options.onReconnected) await options.onReconnected(client);
    else await client.refetchQueries({ include: "active" });
  });
  const wsClient = createClient({
    url: options.wsUri,
    lazy: true,
    webSocketImpl: (options.WebSocketImpl ?? WebSocket) as typeof WebSocket,
    keepAlive: WS_KEEP_ALIVE_MS,
    connectionAckWaitTimeout: WS_ACK_TIMEOUT_MS,
    retryAttempts: Infinity,
    retryWait: (retries) => new Promise((resolve) => setTimeout(resolve, wsBackoffMs(retries))),
    // Every failure is retried (the library treats a plain socket error as fatal by default), except after closeSocket.
    shouldRetry: () => !ending,
    // Runs on every (re)connect, so the handshake always carries the current token.
    connectionParams: async () => {
      handshaking++;
      try {
        let token = await session.getAccessToken();
        if (rejected && token === rejected) {
          await session.refresh(rejected);
          token = await session.getAccessToken();
        }
        rejected = null;
        lastSent = token;
        return { ...(await baseHeaders(undefined, false)), authorization: token ? `Bearer ${token}` : "" };
      } finally {
        handshaking--;
      }
    },
    on: {
      connecting: () => {
        ending = false;
      },
      connected: () => reconnected.onConnected(),
      closed: (event) => {
        reconnected.onClosed();
        const code = (event as { code?: number } | null)?.code;
        if (code === WS_FORBIDDEN || code === WS_UNAUTHORIZED) rejected = lastSent;
      },
    },
  });
  const wsLink = new GraphQLWsLink(wsClient);

  // terminate() makes every live subscription reconnect (through connectionParams, so with the new token) and resubscribe.
  const reconnectSocket = () => {
    reconnected.markSelfInitiated();
    wsClient.terminate();
  };
  // A refresh inside the handshake itself is already picked up by it.
  session.onRefreshed(() => {
    if (!handshaking) reconnectSocket();
  });

  // After closeSocket the subscriptions end without an error: the user is gone.
  const quietWsLink = new ApolloLink(
    (operation) =>
      new Observable<FetchResult>((observer) => {
        const handle = wsLink.request(operation).subscribe({
          next: (value) => observer.next(value),
          error: (error) => (ending ? observer.complete() : observer.error(error)),
          complete: () => observer.complete(),
        });
        return () => handle.unsubscribe();
      }),
  );

  const isSessionError = options.isSessionError ?? ((e: GraphQLFormattedError) => isSessionErrorCode(e.extensions?.code));

  const errorLink = onError((response) => {
    const { graphQLErrors, networkError, operation, forward } = response;
    const failedToken = operation.getContext().authToken as string | null | undefined;
    const rejectedBy = (errors: readonly GraphQLFormattedError[] | undefined, error?: unknown) =>
      statusOf(error) === 401 || (errors ?? []).some((e) => isSessionError(e, operation));
    if (!failedToken || !rejectedBy(graphQLErrors, networkError)) return options.onOtherError?.(response);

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
    defaultOptions: persistor
      ? {
          ...options.defaultOptions,
          watchQuery: { fetchPolicy: "cache-and-network", ...options.defaultOptions?.watchQuery },
        }
      : options.defaultOptions,
    link: ApolloLink.from([
      errorLink,
      authLink,
      split(
        ({ query }) => {
          const def = getMainDefinition(query);
          return def.kind === "OperationDefinition" && def.operation === "subscription";
        },
        quietWsLink,
        ApolloLink.from([
          retryLink,
          createTimeoutLink(options.queryTimeoutMs ?? QUERY_TIMEOUT_MS, options.mutationTimeoutMs ?? MUTATION_TIMEOUT_MS),
          httpLink,
        ]),
      ),
    ]),
  });
  runtimes.set(client, session);

  let stopAutoSave: (() => void) | undefined;
  let disposed = false;
  if (persistor) {
    client.onClearStore(() => persistor.clear());
    client.onResetStore(() => persistor.clear());
  }
  const restored = persistor
    ? persistor.restore().then(() => {
        if (disposed) return;
        stopAutoSave = startAutoSave(persistor, {
          subscribeAppState: (listener) => {
            const sub = AppState.addEventListener("change", listener);
            return () => sub.remove();
          },
        });
      })
    : Promise.resolve();

  return {
    restored,
    client,
    session,
    reconnectSocket,
    closeSocket: () => {
      ending = true;
      reconnected.markSelfInitiated();
      wsClient.terminate();
    },
    dispose: () => {
      ending = true;
      disposed = true;
      stopAutoSave?.();
      reconnected.dispose();
      Promise.resolve(wsClient.dispose()).catch((error) => logger.warn("Failed to close the WebSocket", error));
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
