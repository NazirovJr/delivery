// Apollo
import { loadDevMessages, loadErrorMessages } from "@apollo/client/dev";

// Core
import { getAuthSession } from "@dastras/core";
import React, { useCallback, useEffect, useMemo, useState } from "react";

// Constants
import { getStoreId, removeItem } from "@/lib/services";
import { roleStorageKey } from "@/lib/utils/methods/role-access";
import { useStoreMode } from "@/lib/context/global/store-mode.context";

// Interfaces
import { IAuthContext, IAuthProviderProps } from "@/lib/utils/interfaces";

// Expo
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";

// I18n
import i18next, { i18nReady } from "@/i18next";

export const AuthContext = React.createContext<IAuthContext>(
  {} as IAuthContext,
);

export const AuthProvider: React.FC<IAuthProviderProps> = ({
  client,
  children,
}) => {
  // States
  const [isSelected, setIsSelected] = useState("");
  const [isInitialized, setIsInitialized] = useState(false);
  const [token, setToken] = useState<string>("");
  const { storeIdKey, tokenKey } = useStoreMode();

  const setTokenAsync = useCallback(
    async (token: string, refreshToken?: string | null) => {
      await getAuthSession(client).saveTokens({
        accessToken: token,
        refreshToken,
      });
      await client.clearStore();
      setToken(token);
    },
    [client],
  );

  // Handlers
  // The language is chosen in i18next.ts (stored, else ru/tg by system locale); just mirror it.
  const handleSetCurrentLanguage = async () => {
    await i18nReady;
    setIsSelected(i18next.language);
  };

  const logout = useCallback(async () => {
    try {
      await Promise.all([
        client.clearStore(),
        getAuthSession(client).logout(),
        removeItem(storeIdKey),
        removeItem(roleStorageKey(storeIdKey)),
      ]);

      setToken("");
      router.replace("/(un-protected)/login");
    } catch {
      return;
    }
  }, [client, storeIdKey, tokenKey]);

  const checkAuth = useCallback(async () => {
    try {
      const token = await SecureStore.getItemAsync(tokenKey);
      const storeId = await getStoreId(storeIdKey);

      if (!storeId || !token) {
        return await logout();
      }
      setToken(token);
    } catch {
      await logout();
    } finally {
      setIsInitialized(true);
    }
  }, [logout, storeIdKey, tokenKey]);

  // UseEffects
  useEffect(() => {
    handleSetCurrentLanguage();
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (__DEV__) {
      loadDevMessages();
      loadErrorMessages();
    }
  }, []);

  const values = useMemo<IAuthContext>(
    () => ({
      isInitialized,
      token: token ?? "",
      logout,
      setTokenAsync,
      isSelected,
      setIsSelected,
    }),
    [isInitialized, isSelected, logout, setTokenAsync, token],
  );

  return <AuthContext.Provider value={values}>{children}</AuthContext.Provider>;
};
