import { jwtDecode } from "jwt-decode";

import { REFRESH_TOKEN, REVOKE_REFRESH_TOKEN } from "./operations";
import type { TokenPair, TokenStorage } from "./tokens";

export type RefreshResult = "ok" | "expired" | "unavailable";

export interface SessionOptions {
  tokens: TokenStorage;
  httpUri: string;
  fetch?: typeof fetch;
  // Headers the refresh request needs besides content-type (language, platform, public-access proof).
  requestHeaders: (operationName: string) => Promise<Record<string, string>>;
  // Refresh this long before the access token expires.
  refreshSkewMs?: number;
  now?: () => number;
  onSessionExpired: () => void | Promise<void>;
  // Sessions with the same key share one in-flight exchange (the client and the background location task
  // of one account run in the same JS runtime but hold separate session objects).
  lockKey?: string;
}

export interface AuthSession {
  readonly tokens: TokenStorage;
  // The token to send now, refreshed first when it is about to expire. null when there is no session.
  getAccessToken(): Promise<string | null>;
  // One exchange at a time. `failedToken` is the token a rejected request carried: when storage already
  // holds a newer one, another request refreshed meanwhile and no second exchange is made.
  refresh(failedToken?: string | null): Promise<RefreshResult>;
  saveTokens(pair: TokenPair): Promise<void>;
  // Revokes the refresh token on the server (best effort, works offline) and forgets both tokens.
  logout(): Promise<void>;
  // Forgets the tokens and tells the app to show the login screen.
  expire(): Promise<void>;
  onRefreshed(listener: () => void): () => void;
}

const SESSION_CODES = ["UNAUTHENTICATED", "TOKEN_EXPIRED", "INVALID_TOKEN"];
export const isSessionErrorCode = (code: unknown) => SESSION_CODES.includes(String(code).toUpperCase());

// Seconds until expiry from the JWT; null when the token is unreadable (the server then decides).
const secondsLeft = (token: string, nowMs: number): number | null => {
  try {
    const { exp } = jwtDecode<{ exp?: unknown }>(token);
    return typeof exp === "number" ? exp - nowMs / 1000 : null;
  } catch {
    return null;
  }
};

/** JWT expiry in epoch ms; null when the token is missing, unreadable or has no `exp`. */
export const getJwtExpiryTime = (token: string | null | undefined): number | null => {
  if (!token) return null;
  const left = secondsLeft(token, 0);
  return left === null ? null : left * 1000;
};

const REQUEST_TIMEOUT_MS = 10_000;
const flights = new Map<string, Promise<RefreshResult>>();

export const createAuthSession = (options: SessionOptions): AuthSession => {
  const { tokens, httpUri, requestHeaders, onSessionExpired } = options;
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const skewMs = options.refreshSkewMs ?? 60_000;
  const now = options.now ?? Date.now;
  const listeners = new Set<() => void>();
  const lock = options.lockKey ?? `session-${Math.random()}`;

  const post = async (operationName: string, query: string, variables: Record<string, unknown>) => {
    // A hung request would block every caller waiting for the refresh.
    const controller = typeof AbortController === "undefined" ? undefined : new AbortController();
    const timer = setTimeout(() => controller?.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await doFetch(httpUri, {
        method: "POST",
        headers: { "content-type": "application/json", ...(await requestHeaders(operationName)) },
        body: JSON.stringify({ operationName, query, variables }),
        signal: controller?.signal,
      });
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  };

  const queryText = (doc: typeof REFRESH_TOKEN) => doc.loc?.source.body ?? "";

  const exchange = async (): Promise<RefreshResult> => {
    const refreshToken = await tokens.getRefreshToken();
    if (!refreshToken) return "expired";
    let body;
    try {
      body = await post("RefreshToken", queryText(REFRESH_TOKEN), { token: refreshToken });
    } catch {
      return "unavailable";
    }
    const pair = body?.data?.refreshToken;
    if (pair?.token) {
      await tokens.save({ accessToken: pair.token, refreshToken: pair.refreshToken });
      listeners.forEach((listener) => listener());
      return "ok";
    }
    const errors: { extensions?: { code?: unknown } }[] = body?.errors ?? [];
    // Only a verdict from the server ends the session; a gateway or 5xx page must not log anyone out.
    if (errors.some((e) => isSessionErrorCode(e.extensions?.code))) return "expired";
    return "unavailable";
  };

  const session: AuthSession = {
    tokens,

    async getAccessToken() {
      const token = await tokens.getAccessToken();
      if (!token) return null;
      const left = secondsLeft(token, now());
      if (left === null || left * 1000 > skewMs) return token;
      if (!(await tokens.getRefreshToken())) {
        // Legacy session without a refresh token: send it while it is valid, drop it once it is not.
        if (left > 0) return token;
        await session.expire();
        return null;
      }
      const result = await session.refresh(token);
      if (result === "ok") return tokens.getAccessToken();
      return result === "unavailable" && left > 0 ? token : null;
    },

    async refresh(failedToken) {
      if (flights.has(lock)) return flights.get(lock)!;
      if (failedToken) {
        const current = await tokens.getAccessToken();
        if (current && current !== failedToken) return "ok";
      }
      // A parallel caller may have started while the storage read above was pending.
      if (flights.has(lock)) return flights.get(lock)!;
      const flight = exchange()
        .then(async (result) => {
          if (result === "expired") await session.expire();
          return result;
        })
        .finally(() => {
          flights.delete(lock);
        });
      flights.set(lock, flight);
      return flight;
    },

    saveTokens: (pair) => tokens.save(pair),

    async logout() {
      const refreshToken = await tokens.getRefreshToken();
      if (refreshToken) {
        try {
          await post("RevokeRefreshToken", queryText(REVOKE_REFRESH_TOKEN), { token: refreshToken });
        } catch {
          // Logging out must work offline; the token dies on its own after 30 days.
        }
      }
      await tokens.clear();
    },

    async expire() {
      await tokens.clear();
      await onSessionExpired();
    },

    onRefreshed(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return session;
};
