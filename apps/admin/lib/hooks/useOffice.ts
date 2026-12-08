import { useQuery, useSubscription } from "@apollo/client";
import { useCallback, useEffect, useRef } from "react";

import {
  OFFICE_RIDERS,
  SUBSCRIPTION_OFFICE_INBOX,
  SUBSCRIPTION_OFFICE_ORDERS,
} from "@/lib/apollo/documents";
import type { OfficeChatQuery, OfficeRidersQuery } from "@/lib/gql/graphql";
import type { Strict } from "@/lib/gql/strict";

export type Message = Strict<OfficeChatQuery>["officeChat"][number];
export type OfficeRider = Strict<OfficeRidersQuery>["officeRiders"][number];

// Runs `fn` when any order changes; bursts of events collapse into one call.
export function useOrderEvents(fn: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(fn);
  latest.current = fn;
  useSubscription(SUBSCRIPTION_OFFICE_ORDERS, {
    onData: () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => latest.current(), 300);
    },
  });
  useEffect(() => () => clearTimeout(timer.current), []);
}

// Couriers with unread counts and last messages; refreshed when a courier writes.
export function useRiders(search = "", onlineOnly = false, skip = false) {
  const q = useQuery(OFFICE_RIDERS, {
    variables: { search: search || undefined, onlineOnly: onlineOnly || undefined },
    skip,
    fetchPolicy: "cache-and-network",
  });
  const { refetch } = q;
  useSubscription(SUBSCRIPTION_OFFICE_INBOX, { skip, onData: useCallback(() => void refetch(), [refetch]) });
  return q;
}
