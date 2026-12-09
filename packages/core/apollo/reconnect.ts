import { logger } from "../logger";

export const RECONNECT_REFETCH_DELAY_MS = 1000;

// Refetches once after the socket reconnects (not on the first connect). A burst of reconnects is collapsed
// into one refetch, and none runs while another is in flight.
export const createReconnectRefetcher = (refetch: () => Promise<unknown>, delayMs = RECONNECT_REFETCH_DELAY_MS) => {
  let connectedBefore = false;
  let open = false;
  let selfInitiated = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inflight = false;

  const run = () => {
    timer = undefined;
    if (inflight) return;
    inflight = true;
    // Starting from a resolved promise also catches a synchronous throw from refetch.
    Promise.resolve()
      .then(refetch)
      .catch((error) => logger.warn("Refetch after websocket reconnect failed", error))
      .finally(() => {
        inflight = false;
      });
  };

  return {
    onConnected: () => {
      open = true;
      const skip = selfInitiated;
      selfInitiated = false;
      const reconnect = connectedBefore;
      connectedBefore = true;
      // A reconnect we caused ourselves (token rotation) lost nothing: no refetch.
      if (!reconnect || skip) return;
      clearTimeout(timer);
      timer = setTimeout(run, delayMs);
    },
    onClosed: () => {
      open = false;
    },
    // Call right before terminating the socket on purpose. Counts only if a socket is open: otherwise no
    // reconnect follows and the flag would swallow a later network one.
    markSelfInitiated: () => {
      if (open) selfInitiated = true;
    },
    dispose: () => {
      clearTimeout(timer);
      timer = undefined;
    },
  };
};
