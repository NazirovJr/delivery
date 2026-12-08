import * as SecureStore from "expo-secure-store";

export interface TokenPair {
  accessToken: string;
  refreshToken?: string | null;
}

// Where an app keeps its session. The factory only talks to this interface.
export interface TokenStorage {
  getAccessToken(): Promise<string | null>;
  getRefreshToken(): Promise<string | null>;
  save(pair: TokenPair): Promise<void>;
  // Forgets both tokens; the app drops its own extra keys (user id...) in onSessionExpired.
  clear(): Promise<void>;
}

export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export const secureKeyValueStore: KeyValueStore = {
  get: (key) => SecureStore.getItemAsync(key),
  set: (key, value) => SecureStore.setItemAsync(key, value),
  remove: (key) => SecureStore.deleteItemAsync(key),
};

export const createSecureTokenStorage = ({
  accessKey,
  refreshKey,
  store = secureKeyValueStore,
}: {
  accessKey: string;
  refreshKey: string;
  store?: KeyValueStore;
}): TokenStorage => ({
  getAccessToken: () => store.get(accessKey),
  getRefreshToken: () => store.get(refreshKey),
  async save({ accessToken, refreshToken }) {
    await store.set(accessKey, accessToken);
    // A login without a refresh token (old server) must not leave the previous account's one behind.
    if (refreshToken) await store.set(refreshKey, refreshToken);
    else await store.remove(refreshKey);
  },
  async clear() {
    await Promise.all([store.remove(accessKey), store.remove(refreshKey)]);
  },
});
