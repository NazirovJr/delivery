import { useQuery } from "@apollo/client";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect } from "react";

import { RIDER_CASH } from "@/lib/apollo/queries/cash.query";
import { cashPollInterval } from "@/lib/utils/cash";

// Cash on hand; refetched on focus and polled while the limit blocks new orders.
export const useRiderCash = () => {
  const { data, loading, error, refetch, startPolling, stopPolling } = useQuery(RIDER_CASH, {
    fetchPolicy: "cache-and-network",
  });

  const cash = data?.riderCash ?? null;
  const pollMs = cashPollInterval(cash?.cashHeld, cash?.cashLimit);
  useEffect(() => {
    if (!pollMs) return;
    startPolling(pollMs);
    return () => stopPolling();
  }, [pollMs, startPolling, stopPolling]);

  useFocusEffect(
    useCallback(() => {
      void refetch().catch(() => undefined);
    }, [refetch]),
  );

  return { cash, loading, error, refetch };
};
