import { DText, useDastras } from "@/lib/ui/dastras";
import NoRecordFound from "@/lib/ui/useable-components/no-record-found";
import { useCallback, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
// UI
import CustomTab from "@/lib/ui/useable-components/custom-tab";
// Constants
import { NO_ORDER_PROMPT, ORDER_DISPATCH_TYPE } from "@/lib/utils/constants";

// Interface
import { IOrderTabsComponentProps } from "@/lib/utils/interfaces";
import { IOrder } from "@/lib/utils/interfaces/order.interface";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";

// Hook
import { useApptheme } from "@/lib/context/theme.context";
import useOrders from "@/lib/hooks/useOrders";
import Order from "@/lib/ui/useable-components/order";
import SetTimeScreenAndAcceptOrder from "@/lib/ui/useable-components/set-order-accept-time";
import { ORDER_TYPE } from "@/lib/utils/types";
import {
  BottomSheetModal,
  BottomSheetModalProvider,
  BottomSheetView,
} from "@gorhom/bottom-sheet";
import { useTranslation } from "react-i18next";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import SpinnerComponent from "@/lib/ui/useable-components/spinner";
import { useKeepAwake } from "expo-keep-awake";
import { useRouter } from "expo-router";
import { ROUTES } from "@/lib/utils/constants/routes";

function HomeNewOrdersMain(props: IOrderTabsComponentProps) {
  // Props
  const { route } = props;

  // Hooks
  const { t } = useTranslation();
  const { appTheme } = useApptheme();
  const { c } = useDastras();
  const router = useRouter();
  const tabBarHeight = useBottomTabBarHeight();
  const { loading, activeOrders, refetch, currentTab, setCurrentTab } =
    useOrders();
  useKeepAwake();

  // Ref
  const bottomSheetModalRef = useRef<BottomSheetModal>(null);

  // States
  const [refreshing, setRefreshing] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<IOrder | null>(null);
  const [showDetails, setShowDetails] = useState<Record<string, boolean>>({});
  // Printer States

  //////////

  const orders = useMemo(
    () =>
      activeOrders.filter((order) =>
        currentTab === ORDER_DISPATCH_TYPE[0]
          ? !order?.isPickedUp
          : order?.isPickedUp,
      ),
    [activeOrders, currentTab],
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const handlePresentModalPress = useCallback((order: IOrder) => {
    setSelectedOrder(order);
    bottomSheetModalRef.current?.present();
  }, []);

  const handleDismissModal = useCallback(() => {
    setSelectedOrder(null);
    bottomSheetModalRef.current?.dismiss();
  }, []);

  const handleOrderAccepted = useCallback(() => {
    setSelectedOrder(null);
    bottomSheetModalRef.current?.dismiss();
    router.replace(ROUTES.processingOrders);
  }, [router]);

  const toggleShowDetails = useCallback((itemId: string) => {
    setShowDetails((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  }, []);

  const renderOrderItem = useCallback(
    ({ item }: { item: IOrder }) => (
      <Order
        tab={route.key as ORDER_TYPE}
        order={item}
        handlePresentModalPress={handlePresentModalPress}
        showDetails={showDetails}
        onToggleDetails={toggleShowDetails}
      />
    ),
    [handlePresentModalPress, route.key, showDetails, toggleShowDetails],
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
    <GestureHandlerRootView style={style.gestureContainer}>
      <BottomSheetModalProvider>
        <View
          className="pt-14 flex-1 items-center"
          style={[
            style.container,
            { backgroundColor: appTheme.themeBackground },
          ]}
        >
          <CustomTab
            options={ORDER_DISPATCH_TYPE}
            deliveryCount={
              activeOrders?.filter((o) => !o.isPickedUp).length ?? 0
            }
            pickupCount={
              activeOrders?.filter((o) => !!o.isPickedUp).length ?? 0
            }
            selectedTab={currentTab}
            setSelectedTab={setCurrentTab}
          />

          <View className="flex-1 w-full">
            {loading && (!orders || orders?.length < 1) ? (
              <View className="flex-1">
                <SpinnerComponent />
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

        <BottomSheetModal
          ref={bottomSheetModalRef}
          style={{ backgroundColor: c.surfaceRaised }}
          handleComponent={() => (
            <View
              style={{
                backgroundColor: c.surfaceRaised,
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: 10,
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
              }}
            >
              <View
                style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.line }}
              />
            </View>
          )}
        >
          <BottomSheetView
            style={[
              style.contentContainer,
              { backgroundColor: c.surfaceRaised },
            ]}
          >
            {selectedOrder?._id && (
              <SetTimeScreenAndAcceptOrder
                id={selectedOrder?._id ?? ""}
                orderId={selectedOrder?.orderId ?? ""}
                handleDismissModal={handleDismissModal}
                onOrderAccepted={handleOrderAccepted}
              />
            )}
          </BottomSheetView>
        </BottomSheetModal>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}

export default HomeNewOrdersMain;

const style = StyleSheet.create({
  container: { flex: 1 },
  gestureContainer: {
    flex: 1,
  },
  contentContainer: {
    flex: 1,
    alignItems: "center",
    paddingBottom: 30,
  },
  listContent: {
    paddingBottom: 16,
  },
});
