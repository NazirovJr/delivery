import { router } from "expo-router";
import { ComponentType } from "react";
import { useTranslation } from "react-i18next";

import { useAuth } from "@/lib/context/auth";
import { Capability, hasCapability } from "@/lib/utils/capability";

import { Empty, Screen } from "./common";
import { AppBar, space } from "./dastras";

// Wraps a route so a deep link or push without the capability gets a "no access" screen and the screen's queries never run.
export function withCapability<P extends object>(need: Capability, Wrapped: ComponentType<P>) {
  function Guarded(props: P) {
    const { me } = useAuth();
    const { t } = useTranslation();
    if (!hasCapability(me?.capabilities, need)) {
      return (
        <Screen>
          <AppBar
            title=""
            onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))}
            backLabel={t("common.back")}
            style={{ paddingHorizontal: space[4] }}
          />
          <Empty text={t("common.noAccess")} />
        </Screen>
      );
    }
    return <Wrapped {...props} />;
  }
  Guarded.displayName = `Guarded(${Wrapped.displayName || Wrapped.name})`;
  return Guarded;
}
