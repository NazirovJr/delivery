import * as Sentry from "@sentry/react-native";
import { createSentrySink, setLogSink } from "@dastras/core";

// logger warn/error reach Sentry; captureMessage does nothing until init (no DSN: stays silent).
setLogSink(createSentrySink(Sentry));

// Sentry Handler
// Note: initSentry runs at module load (before React mounts) so it can't read
// ConfigurationContext/useEnvVars (those are hooks). The build type is derived
// from __DEV__, which mirrors environment.ts's own dev/prod split.
export const initSentry = () => {
  // Dastras: crash reports go only to our own Sentry project, if one is set.
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    // Tag events by build so production crashes aren't mis-triaged as "development".
    environment: __DEV__ ? "development" : "production",
    debug: false,
    // Sample fewer transactions in production to cut cost/noise.
    tracesSampleRate: __DEV__ ? 0.3 : 0.1,
  });
};
