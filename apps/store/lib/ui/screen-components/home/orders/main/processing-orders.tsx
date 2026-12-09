import { DText, useDastras } from "@/lib/ui/dastras";
import NoRecordFound from "@/lib/ui/useable-components/no-record-found";
import { useCallback, useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
// UI
import CustomTab from "@/lib/ui/useable-components/custom-tab";
import Spinner from "@/lib/ui/useable-components/spinner";
// Constants
import { NO_ORDER_PROMPT, ORDER_DISPATCH_TYPE } from "@/lib/utils/constants";

// Interface
import { IOrderTabsComponentProps } from "@/lib/utils/interfaces";
import { IOrder } from "@/lib/utils/interfaces/order.interface";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";

// Hook
import useOrders from "@/lib/hooks/useOrders";
import Order from "@/lib/ui/useable-components/order";
import { sortProcessingOrders } from "@/lib/utils/methods/order-groups";
import { ORDER_TYPE } from "@/lib/utils/types";
import { useKeepAwake } from "expo-keep-awake";
import { useTranslation } from "react-i18next";

function HomeProcessingOrdersMain(props: IOrderTabsComponentProps) {
  // Props
  const { route } = props;

  // Hooks
  const { t } = useTranslation();
  const { c } = useDastras();
  const tabBarHeight = useBottomTabBarHeight();
  const { loading, processingOrders, refetch, currentTab, setCurrentTab } =
    useOrders();
  useKeepAwake();

  // const { loading: mutateLoading } = useAcceptOrder();

  // States
  const [refreshing, setRefreshing] = useState(false);
  const [showDetails, setShowDetails] = useState<Record<string, boolean>>({});

  // Handlers
  const orders = useMemo(
    () =>
      sortProcessingOrders(
        processingOrders.filter((order) =>
          currentTab === ORDER_DISPATCH_TYPE[0]
            ? !order?.isPickedUp
            : order?.isPickedUp,
        ),
      ),
    [currentTab, processingOrders],
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const toggleShowDetails = useCallback((itemId: string) => {
    setShowDetails((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  }, []);

  const renderOrderItem = useCallback(
    ({ item }: { item: IOrder }) => (
      <Order
        tab={route.key as ORDER_TYPE}
        order={item}
        showDetails={showDetails}
        onToggleDetails={toggleShowDetails}
      />
    ),
    [route.key, showDetails, toggleShowDetails],
  );

  const renderEmptyState = () =>
    orders?.length === 0 ? (
      <NoRecordFound msg={NO_ORDER_PROMPT[route.key]} />
    ) : (
      <DText color="inkMuted" align="center">
        {t("Pull down to refresh")}
      </DText>
    );

  return (
    <View
      className="pt-14 flex-1 items-center"
      style={[style.container, { backgroundColor: c.surface }]}
    >
      <CustomTab
        options={ORDER_DISPATCH_TYPE}
        selectedTab={currentTab}
        setSelectedTab={setCurrentTab}
        deliveryCount={
          processingOrders?.filter((o) => !o.isPickedUp).length ?? 0
        }
        pickupCount={
          processingOrders?.filter((o) => !!o.isPickedUp).length ?? 0
        }
      />

      <View className="flex-1 w-full">
        {loading && (!orders || orders.length < 1) ? (
          <View className="flex-1">
            <Spinner />
          </View>
        ) : orders?.length > 0 ? (
          <FlatList
            className="w-full"
            contentContainerStyle={[
              style.listContent,
              { paddingBottom: tabBarHeight + 24 },
            ]}
            keyExtractor={(item) => item._id}
            data={orders}
            showsVerticalScrollIndicator={false}
            refreshing={refreshing}
            onRefresh={onRefresh}
            initialNumToRender={20} // render more items up front
            maxToRenderPerBatch={20} // reduce batching delays
            windowSize={5} // keep more items around viewport
            renderItem={renderOrderItem}
            ListEmptyComponent={renderEmptyState}
          />
        ) : (
          renderEmptyState()
        )}
      </View>
    </View>
  );
}

export default HomeProcessingOrdersMain;

const style = StyleSheet.create({
  container: { flex: 1 },
  listContent: {
    paddingBottom: 16,
  },
});
