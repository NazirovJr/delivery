import { useQuery, useSubscription } from "@apollo/client";
import { useOnReconnect } from "@dastras/core";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  OFFICE_RIDERS,
  SUBSCRIPTION_OFFICE_INBOX,
  SUBSCRIPTION_OFFICE_ORDERS,
} from "@/lib/apollo/documents";

export type Message = {
  _id: string;
  riderId: string;
  message: string;
  fromOffice: boolean;
  senderName?: string | null;
  isRead: boolean;
  createdAt: string;
};

export type OfficeRider = {
  _id: string;
  name?: string | null;
  phone?: string | null;
  vehicleType?: string | null;
  available: boolean;
  isActive: boolean;
  locationUpdatedAt?: string | null;
  activeOrders: number;
  unread: number;
  lastMessage?: Message | null;
};

const RESUBSCRIBE_MS = 5000;

// Runs `fn` when any order changes; bursts of events collapse into one call. `failed` is true while the
// subscription is down: the lists may be stale, so the screen shows a banner. The subscription is retried
// and `fn` runs again when the connection comes back, so nothing stays outdated.
export function useOrderEvents(fn: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const retry = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(fn);
  latest.current = fn;
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(false);

  useSubscription(SUBSCRIPTION_OFFICE_ORDERS, {
    skip: paused,
    onData: () => {
      setFailed(false);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => latest.current(), 300);
    },
    onError: () => {
      setFailed(true);
      setPaused(true);
      clearTimeout(retry.current);
      retry.current = setTimeout(() => setPaused(false), RESUBSCRIBE_MS);
    },
  });
  useOnReconnect(() => {
    setPaused(false);
    latest.current();
  });
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      clearTimeout(retry.current);
    },
    [],
  );
  return { failed };
}

// Couriers with unread counts and last messages; refreshed when a courier writes.
export function useRiders(search = "", onlineOnly = false, skip = false) {
  const q = useQuery<{ officeRiders: OfficeRider[] }>(OFFICE_RIDERS, {
    variables: { search: search || undefined, onlineOnly: onlineOnly || undefined },
    skip,
    fetchPolicy: "cache-and-network",
  });
  const { refetch } = q;
  useSubscription(SUBSCRIPTION_OFFICE_INBOX, { skip, onData: useCallback(() => void refetch(), [refetch]) });
  return q;
}
