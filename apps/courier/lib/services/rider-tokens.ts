import { createSecureTokenStorage } from "@dastras/core";

import { getSecureItem, removeSecureItem, setSecureItem } from "@/lib/services/secure-storage";

// One storage for the Apollo client and the background location task of the same account.
export const createRiderTokens = (tokenKey: string, refreshTokenKey: string) =>
  createSecureTokenStorage({
    accessKey: tokenKey,
    refreshKey: refreshTokenKey,
    store: {
      get: (key) => getSecureItem(key),
      set: (key, value) => setSecureItem(key, value),
      remove: (key) => removeSecureItem(key),
    },
  });
