/* eslint-disable no-console */
// The only place that may touch console. Dev: console. Release: debug/info are dropped,
// warn/error go to the registered sink (Sentry). Only a message plus code / operation name is
// ever logged: never GraphQL variables, headers or whole error objects.

declare const __DEV__: boolean;

export type LogMeta = { code?: string | number; operation?: string };
export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogSink = (level: "warn" | "error", message: string, meta: LogMeta) => void;

type SentryLike = {
  captureMessage: (
    message: string,
    context?: { level?: "warning" | "error"; tags?: Record<string, string> },
  ) => unknown;
};

const MAX_LENGTH = 300;
let sink: LogSink | undefined;

export const setLogSink = (next?: LogSink) => {
  sink = next;
};

// `import * as Sentry from "@sentry/react-native"; setLogSink(createSentrySink(Sentry))`
export const createSentrySink =
  (sentry: SentryLike): LogSink =>
  (level, message, { code, operation }) => {
    const tags: Record<string, string> = {};
    if (code !== undefined) tags.code = String(code);
    if (operation) tags.operation = operation;
    sentry.captureMessage(message, { level: level === "warn" ? "warning" : "error", tags });
  };

type ErrorLike = {
  message?: unknown;
  code?: unknown;
  statusCode?: unknown;
  extensions?: { code?: unknown };
  graphQLErrors?: { extensions?: { code?: unknown } }[];
  networkError?: { statusCode?: unknown } | null;
};

const asCode = (v: unknown) => (typeof v === "string" || typeof v === "number" ? v : undefined);

// Message and code of an unknown thrown value, nothing else.
export const describeError = (error: unknown): { message: string; code?: string | number } => {
  if (typeof error === "string") return { message: error.slice(0, MAX_LENGTH) };
  if (!error || typeof error !== "object") return { message: "" };
  const e = error as ErrorLike;
  return {
    message: typeof e.message === "string" ? e.message.slice(0, MAX_LENGTH) : "",
    code:
      asCode(e.code) ??
      asCode(e.extensions?.code) ??
      asCode(e.graphQLErrors?.[0]?.extensions?.code) ??
      asCode(e.networkError?.statusCode) ??
      asCode(e.statusCode),
  };
};

const emit = (level: LogLevel, message: string, error?: unknown, meta: LogMeta = {}) => {
  const described = error === undefined ? undefined : describeError(error);
  const safe: LogMeta = {
    code: meta.code ?? described?.code,
    ...(meta.operation ? { operation: meta.operation } : {}),
  };
  const text = described?.message ? `${message}: ${described.message}` : message;

  if (__DEV__) {
    const extra = safe.code !== undefined || safe.operation ? [safe] : [];
    console[level === "debug" ? "log" : level](`[${level}] ${text}`, ...extra);
    return;
  }
  if (level === "warn" || level === "error") {
    try {
      sink?.(level, text, safe);
    } catch {
      // reporting must never break the app
    }
  }
};

export const logger = {
  debug: (message: string, error?: unknown, meta?: LogMeta) => emit("debug", message, error, meta),
  info: (message: string, error?: unknown, meta?: LogMeta) => emit("info", message, error, meta),
  warn: (message: string, error?: unknown, meta?: LogMeta) => emit("warn", message, error, meta),
  error: (message: string, error?: unknown, meta?: LogMeta) => emit("error", message, error, meta),
};
