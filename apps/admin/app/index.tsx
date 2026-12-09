import { Redirect } from "expo-router";
import { useTranslation } from "react-i18next";

import { useAuth } from "@/lib/context/auth";
import { ErrorState, Loading, Screen } from "@/lib/ui/common";

export default function Index() {
  const { status, reload, can } = useAuth();
  const { t } = useTranslation();
  if (status === "loading") return <Loading />;
  if (status === "error") {
    return (
      <Screen>
        <ErrorState label={t("common.error")} retry={t("common.retry")} onRetry={reload} />
      </Screen>
    );
  }
  return <Redirect href={status !== "in" ? "/login" : can("dispatch") ? "/orders" : can("couriers") ? "/chats" : "/settings"} />;
}
