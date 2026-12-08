import { useApolloClient } from "@apollo/client";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { OFFICE_ME, OFFICE_SAVE_TOKEN } from "@/lib/apollo/documents";
import type { OfficeMeQuery } from "@/lib/gql/graphql";
import type { Strict } from "@/lib/gql/strict";
import { closeSocket, setOnSessionExpired, TOKEN_KEY } from "@/lib/apollo";
import { Capability } from "@/lib/utils/capability";
import { registerForPush } from "@/lib/utils/push";

export type { Capability };
export type OfficeMe = NonNullable<OfficeMeQuery["officeMe"]>;
type Status = "loading" | "out" | "in" | "error";

type AuthValue = {
  status: Status;
  me: OfficeMe | null;
  can: (c: Capability) => boolean;
  signIn: (token: string, me: OfficeMe) => Promise<void>;
  signOut: () => Promise<void>;
  reload: () => void;
};

const AuthContext = createContext<AuthValue>({} as AuthValue);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useApolloClient();
  const [status, setStatus] = useState<Status>("loading");
  const [me, setMe] = useState<OfficeMe | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      setStatus("loading");
      const token = await SecureStore.getItemAsync(TOKEN_KEY);
      if (!token) return alive && setStatus("out");
      try {
        const { data } = await client.query({ query: OFFICE_ME, fetchPolicy: "network-only" });
        if (!alive) return;
        if (data?.officeMe) {
          setMe(data.officeMe);
          setStatus("in");
        } else {
          await SecureStore.deleteItemAsync(TOKEN_KEY);
          setStatus("out");
        }
      } catch {
        // A rejected token is cleared by the Apollo error link; anything else is a network problem.
        if (alive) setStatus((await SecureStore.getItemAsync(TOKEN_KEY)) ? "error" : "out");
      }
    })();
    return () => {
      alive = false;
    };
  }, [client, attempt]);

  // The Apollo link drops the token on a rejected session; mirror that here so the UI leaves "in".
  useEffect(() => {
    setOnSessionExpired(() => {
      setMe(null);
      setStatus("out");
      void client.clearStore().catch(() => {});
    });
    return () => setOnSessionExpired(null);
  }, [client]);

  useEffect(() => {
    if (status !== "in") return;
    registerForPush().then((token) => {
      if (token) client.mutate({ mutation: OFFICE_SAVE_TOKEN, variables: { token } }).catch(() => {});
    });
  }, [status, client]);

  const signIn = useCallback(
    async (token: string, user: OfficeMe) => {
      await SecureStore.setItemAsync(TOKEN_KEY, token);
      await client.clearStore();
      setMe(user);
      setStatus("in");
      router.replace("/");
    },
    [client],
  );

  const signOut = useCallback(async () => {
    try {
      await client.mutate({ mutation: OFFICE_SAVE_TOKEN, variables: { token: null } });
    } catch {
      // Signing out must work offline too.
    }
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    closeSocket();
    await client.clearStore();
    setMe(null);
    setStatus("out");
    router.replace("/login");
  }, [client]);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      me,
      can: (c) => !!me?.capabilities.includes(c),
      signIn,
      signOut,
      reload: () => setAttempt((n) => n + 1),
    }),
    [status, me, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
