/* eslint-disable @typescript-eslint/no-require-imports */

import { useUserContext } from "@/lib/context/global/user.context";
import Order from "@/lib/ui/useable-components/order";
import { DText, Icon, useDastras } from "@/lib/ui/dastras";
import { NO_ORDER_PROMPT } from "@/lib/utils/constants";
import { IOrderTabsComponentProps } from "@/lib/utils/interfaces";
import { IOrder } from "@/lib/utils/interfaces/order.interface";
import { ORDER_TYPE } from "@/lib/utils/types";
import { NetworkStatus } from "@apollo/client";
import { FlashList } from "@shopify/flash-list";
import { ListRenderItem } from "@shopify/flash-list";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Dimensions, StyleSheet, View } from "react-native";

const { height } = Dimensions.get("window");
function HomeDeliveredOrdersMain(props: IOrderTabsComponentProps) {
  // Props
  const { route } = props;

  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const {
    dataProfile,
    errorAssigned,
    assignedOrders,
    refetchAssigned,
    loadMoreAssigned,
    hasMoreAssigned,
    networkStatusAssigned,
  } = useUserContext();

  // Derived from assignedOrders — memoized instead of mirrored into state.
  const orders = useMemo<IOrder[]>(() => {
    if (errorAssigned || !assignedOrders) return [];
    return (
      assignedOrders.filter((o: IOrder) => {
        const isDelivered = ["DELIVERED", "CANCELLED"].includes(o.orderStatus);
        const isCurrentRider = o.rider?._id === dataProfile?._id;
        return isDelivered && isCurrentRider;
      }) ?? []
    );
  }, [assignedOrders, dataProfile?._id, errorAssigned]);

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
    [c.inkMuted, orders?.length, route.key, t],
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
        onEndReached={hasMoreAssigned ? loadMoreAssigned : undefined}
        onEndReachedThreshold={0.5}
        renderItem={renderItem}
        ListFooterComponent={<View style={{ height: 200 }} />}
        ListEmptyComponent={renderListEmptyComponent}
      />
    </View>
  );
}

export default HomeDeliveredOrdersMain;

const style = StyleSheet.create({
  // Clears the absolutely positioned order tabs (about 58 dp) with a small gap.
  container: {
    paddingTop: 68,
    paddingBottom: 8,
  },
});
