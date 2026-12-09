/* eslint-disable @typescript-eslint/no-require-imports */
// Core
import { useMemo } from "react";
import { ListRenderItem } from "@shopify/flash-list";
import { useCallback } from "react";

import { NetworkStatus } from "@apollo/client";
import { Dimensions, StyleSheet, View } from "react-native";

// Components
import Order from "@/lib/ui/useable-components/order";
import { DText, Icon, useDastras } from "@/lib/ui/dastras";
// Context
import { useUserContext } from "@/lib/context/global/user.context";
// Constants
import { NO_ORDER_PROMPT } from "@/lib/utils/constants";
// Interface
import { IOrderTabsComponentProps } from "@/lib/utils/interfaces";
import { IOrder } from "@/lib/utils/interfaces/order.interface";
// Types
import { ORDER_TYPE } from "@/lib/utils/types";
import { FlashList } from "@shopify/flash-list";
import { useTranslation } from "react-i18next";
import { useRiderMode } from "@/lib/context/global/rider-mode.context";
import { isProcessingOrderForMode } from "@/lib/utils/order-state";

const { height } = Dimensions.get("window");
function HomeProcessingOrdersMain(props: IOrderTabsComponentProps) {
  // Props
  const { route } = props;

  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const { mode } = useRiderMode();
  const {
    errorAssigned,
    assignedOrders,
    refetchAssigned,
    networkStatusAssigned,
  } = useUserContext();

  // Derived from assignedOrders — memoized instead of mirrored into state.
  const orders = useMemo<IOrder[]>(() => {
    if (errorAssigned || !assignedOrders) return [];
    return (
      assignedOrders.filter((o: IOrder) => isProcessingOrderForMode(o, mode)) ??
      []
    );
  }, [assignedOrders, errorAssigned, mode]);

  const keyExtractor = useCallback((item: IOrder) => item._id, []);

  const renderItem = useCallback<ListRenderItem<IOrder>>(
    ({ item }) => (
      <Order
        tab={route.key as ORDER_TYPE}
        _id={item._id}
        orderId={item.orderId}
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
        readyAt={item.readyAt}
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
  // const marginBottom = Platform.OS === "ios" ? height * 0.5 : height * 0.01;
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
        ListEmptyComponent={renderListEmptyComponent}
      />
    </View>
  );
}

export default HomeProcessingOrdersMain;

const style = StyleSheet.create({
  // Clears the absolutely positioned order tabs (about 58 dp) with a small gap.
  container: {
    paddingTop: 68,
    paddingBottom: 8,
  },
});
