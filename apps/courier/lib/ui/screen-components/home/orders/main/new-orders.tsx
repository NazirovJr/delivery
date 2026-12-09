/* eslint-disable @typescript-eslint/no-require-imports */
import { NetworkStatus } from "@apollo/client";
import { ListRenderItem } from "@shopify/flash-list";
import { useCallback, useMemo } from "react";
import { Dimensions, StyleSheet, View } from "react-native";

// Context
import { useUserContext } from "@/lib/context/global/user.context";
// UI
import Order from "@/lib/ui/useable-components/order";
// Constants
import { NO_ORDER_PROMPT } from "@/lib/utils/constants";
// Interface
import { IOrderTabsComponentProps } from "@/lib/utils/interfaces";
import { IOrder } from "@/lib/utils/interfaces/order.interface";
// Type
import { ORDER_TYPE } from "@/lib/utils/types";
// Icon
import { DText, Icon, useDastras } from "@/lib/ui/dastras";
import { FlashList } from "@shopify/flash-list";
import CashLimitBanner from "@/lib/ui/screen-components/cash/banner";
import { useTranslation } from "react-i18next";
import { useRiderMode } from "@/lib/context/global/rider-mode.context";
import { isNewOrderForMode } from "@/lib/utils/order-state";

const { height } = Dimensions.get("window");
export default function HomeNewOrdersMain(props: IOrderTabsComponentProps) {
  // Props
  const { route } = props;

  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const { mode } = useRiderMode();
  const {
    errorAssigned,
    assignedOrders,
    dataProfile,
    refetchAssigned,
    networkStatusAssigned,
  } = useUserContext();

  // Orders are purely derived from assignedOrders — memoize instead of the old
  // useState + useEffect pattern (which double-rendered on every subscription
  // event and went stale when loadingAssigned flipped without a ref change).
  const orders = useMemo<IOrder[]>(() => {
    if (errorAssigned || !assignedOrders) return [];
    if (!dataProfile?.available) return [];
    return (
      assignedOrders.filter((o: IOrder) => isNewOrderForMode(o, mode)) ?? []
    );
  }, [assignedOrders, dataProfile?.available, errorAssigned, mode]);

  const keyExtractor = useCallback((item: IOrder) => item._id, []);

  const renderItem = useCallback<ListRenderItem<IOrder>>(
    ({ item }) => (
      <Order
        tab={route.key as ORDER_TYPE}
        _id={item._id}
        orderStatus={item.orderStatus}
        restaurant={item.restaurant}
        deliveryAddress={item.deliveryAddress}
        deliveryAreaTitle={item.deliveryAreaTitle}
        instructions={item.instructions}
        paymentMethod={item.paymentMethod}
        transferStatus={item.transferStatus}
        orderAmount={item.orderAmount}
        errand={item}
        paymentStatus={item.paymentStatus}
        acceptedAt={item.acceptedAt}
        scheduledFor={item.scheduledFor}
        orderId={item.orderId}
        user={item.user}
        recipientName={item.recipientName}
        recipientPhone={item.recipientPhone}
        source={item.source}
        eta={item.eta}
      />
    ),
    [route.key],
  );

  const renderListEmptyComponent = useCallback(
    () => (
      <View
        style={{
          minHeight:
            height > 670 ? height - height * 0.5 : height - height * 0.6,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Icon name="parcel" size={56} color={c.inkMuted} />
        {orders?.length === 0 ? (
          <DText variant="bodyStrong" color="inkMuted" style={{ marginTop: 12 }}>{t(NO_ORDER_PROMPT[route.key])}</DText>
        ) : (
          <DText color="inkMuted">{t("Pull down to refresh")}</DText>
        )}
      </View>
    ),
    [
      c.inkMuted,
      orders?.length,
      route.key,
      t,
    ],
  );

  // Calculate the marginBottom dynamically
  // const marginBottom = Platform.OS === "ios" ? height * 0.0 : height * 0.01;

  // Render
  return (
    <View
      className="flex-1"
      style={[style.container, { backgroundColor: c.surface }]}
    >
      <FlashList
        data={orders}
        keyExtractor={keyExtractor}
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical
        refreshing={networkStatusAssigned === NetworkStatus.refetch}
        onRefresh={refetchAssigned}
        renderItem={renderItem}
        ListHeaderComponent={<CashLimitBanner />}
        ListEmptyComponent={renderListEmptyComponent}
      />
    </View>
  );
}

const style = StyleSheet.create({
  // Clears the absolutely positioned order tabs (about 58 dp) with a small gap.
  container: {
    paddingTop: 68,
    paddingBottom: 8,
  },
});
