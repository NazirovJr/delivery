import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { reportError } from "@/lib/utils/monitoring";

import { ErrorState } from "./common";
import { useDastras } from "./dastras";

// For expo-router `ErrorBoundary` exports: reports the error and offers a retry instead of a white screen.
export function AppErrorScreen({ error, retry }: { error: Error; retry: () => void }) {
  const { t } = useTranslation();
  const { c } = useDastras();
  useEffect(() => reportError(error), [error]);
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <ErrorState label={t("common.crash")} retry={t("common.retry")} onRetry={retry} />
    </View>
  );
}
