import { useApolloClient, useQuery, useSubscription } from "@apollo/client";
import { useOnReconnect } from "@dastras/core";
import { useCallback, useEffect, useRef, useState } from "react";

import { applyOrderEvent } from "@/lib/apollo/order-cache";

import {
  OFFICE_RIDERS,
  SUBSCRIPTION_OFFICE_INBOX,
  SUBSCRIPTION_OFFICE_ORDERS,
} from "@/lib/apollo/documents";
import type { OfficeChatQuery, OfficeRidersQuery } from "@/lib/gql/graphql";
import type { Strict } from "@/lib/gql/strict";

export type Message = Strict<OfficeChatQuery>["officeChat"][number];
export type OfficeRider = Strict<OfficeRidersQuery>["officeRiders"][number];

const RESUBSCRIBE_MS = 5000;

// Puts every order event into the Apollo cache (the order is updated and moved between the cached queues).
// `failed` is true while the subscription is down: the lists may be stale, so the screen shows a banner.
// The subscription is retried; `onResync` runs when the connection comes back, so nothing stays outdated.
export function useOrderEvents(onResync: () => void) {
  const client = useApolloClient();
  const retry = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(onResync);
  latest.current = onResync;
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(false);
  const wasDown = useRef(false);

  useSubscription(SUBSCRIPTION_OFFICE_ORDERS, {
    skip: paused,
    onData: ({ data }) => {
      setFailed(false);
      if (wasDown.current) {
        wasDown.current = false;
        latest.current();
      }
      const order = data.data?.subscriptionOfficeOrders?.order;
      if (order) applyOrderEvent(client.cache, order);
    },
    onError: () => {
      wasDown.current = true;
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
  useEffect(() => () => clearTimeout(retry.current), []);
  return { failed };
}

// Offset paging on top of a useQuery result: `loadMore` fetches the next page (the cache policy appends it).
export function usePaging<T extends { _id: string }>(
  q: { fetchMore: (o: { variables: { offset: number } }) => Promise<{ data?: unknown }>; refetch: () => Promise<unknown> },
  items: readonly T[],
  field: string,
  pageSize: number,
  resetKey: string,
) {
  const [done, setDone] = useState(false);
  const busy = useRef(false);
  useEffect(() => setDone(false), [resetKey]);
  const hasMore = !done && items.length >= pageSize;
  const loadMore = useCallback(async () => {
    if (busy.current || !hasMore) return;
    busy.current = true;
    try {
      const r = await q.fetchMore({ variables: { offset: items.length } });
      const got = (r.data as Record<string, unknown[] | undefined> | undefined)?.[field]?.length ?? 0;
      if (got < pageSize) setDone(true);
    } catch {
      // the screen keeps what it has; the next scroll to the end tries again
    } finally {
      busy.current = false;
    }
  }, [q, items.length, hasMore, field, pageSize]);
  // Back to the first page: used by pull-to-refresh and after the connection returns.
  const refresh = useCallback(() => {
    setDone(false);
    return q.refetch();
  }, [q]);
  return { loadMore, hasMore, refresh };
}

// Couriers with unread counts and last messages; refreshed when a courier writes.
export function useRiders(search = "", onlineOnly = false, skip = false, limit?: number) {
  const q = useQuery(OFFICE_RIDERS, {
    variables: { search: search || undefined, onlineOnly: onlineOnly || undefined, limit },
    skip,
    fetchPolicy: "cache-and-network",
  });
  const { refetch } = q;
  useSubscription(SUBSCRIPTION_OFFICE_INBOX, { skip, onData: useCallback(() => void refetch(), [refetch]) });
  return q;
}
