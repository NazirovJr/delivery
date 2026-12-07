import { useQuery } from "@apollo/client";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView } from "react-native";

import { RIDER_TRANSACTIONS_HISTORY } from "@/lib/apollo/queries";
import { useDastras } from "@/lib/ui/dastras";
import WalletMain from "../../screen-components/wallet/view/main";

export default function WalletScreen() {
  const { c } = useDastras();
  const [refreshing, setRefreshing] = useState(false);
  const { refetch } = useQuery(RIDER_TRANSACTIONS_HISTORY);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);

  // The stack header already handles the top inset.
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.surface }}
      contentContainerStyle={{ flexGrow: 1 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          colors={[c.blue]}
          tintColor={c.blue}
        />
      }
    >
      <WalletMain />
    </ScrollView>
  );
}
