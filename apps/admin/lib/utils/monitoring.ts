import * as Sentry from "@sentry/react-native";

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

// No DSN, no reporting: dev and CI builds stay silent.
export const initMonitoring = () => {
  if (dsn) Sentry.init({ dsn, enabled: !__DEV__ });
};

export const reportError = (error: unknown) => {
  if (dsn) Sentry.captureException(error);
};
