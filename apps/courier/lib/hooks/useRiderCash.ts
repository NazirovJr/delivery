import { useQuery } from "@apollo/client";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";

import { RIDER_CASH } from "@/lib/apollo/queries/cash.query";

// Cash on hand; refetched whenever the screen comes back into focus.
export const useRiderCash = () => {
  const { data, loading, error, refetch } = useQuery(RIDER_CASH, {
    fetchPolicy: "cache-and-network",
  });

  useFocusEffect(
    useCallback(() => {
      void refetch().catch(() => undefined);
    }, [refetch]),
  );

  return { cash: data?.riderCash ?? null, loading, error, refetch };
};
