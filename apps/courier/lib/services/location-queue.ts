import { ApolloError } from "@apollo/client";
import { createBoundedQueue } from "@dastras/core";

// Variables of the updateRiderLocation mutation.
export interface LocationPoint {
  latitude: string;
  longitude: string;
  accuracy: number | null;
  heading: number | null;
  speed: number | null;
  deviceTimestamp: string;
}

// Offline for a long time keeps only the latest fixes; older ones no longer describe where the rider is.
export const MAX_QUEUED_POINTS = 30;
export const locationQueue = createBoundedQueue<LocationPoint>(MAX_QUEUED_POINTS);

// The request never got an answer (offline, timeout): worth queueing. A server verdict is not.
export const isNetworkFailure = (error: unknown): boolean => {
  if (error instanceof ApolloError) {
    const network = error.networkError as { statusCode?: number } | null;
    return Boolean(network) && network?.statusCode === undefined;
  }
  return error instanceof TypeError;
};
