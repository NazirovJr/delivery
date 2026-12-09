import * as Sentry from "@sentry/react-native";
import { createSentrySink, setLogSink } from "@dastras/core";

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

// No DSN, no reporting: dev and CI builds stay silent.
export const initMonitoring = () => {
  if (!dsn) return;
  Sentry.init({ dsn, enabled: !__DEV__ });
  setLogSink(createSentrySink(Sentry));
};

export const reportError = (error: unknown) => {
  if (dsn) Sentry.captureException(error);
};
