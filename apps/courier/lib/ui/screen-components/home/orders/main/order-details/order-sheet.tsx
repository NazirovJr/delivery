import BottomSheet, { BottomSheetScrollView, BottomSheetView } from "@gorhom/bottom-sheet";
import { useRouter } from "expo-router";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Dimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RIDER_ORDERS, SINGLE_VENDOR_RIDER_ORDERS } from "@/lib/apollo/queries";
import { useChatNotifications, useUnreadChat } from "@/lib/context/global/chat-notification.context";
import { useRiderMode } from "@/lib/context/global/rider-mode.context";
import { useUserContext } from "@/lib/context/global/user.context";
import useDetails from "@/lib/hooks/useDetail";
import useOrderDetail from "@/lib/hooks/useOrderDetails";
import { RIDER_SERVER_MODES } from "@/lib/mode/rider-mode";
import ItemDetails from "@/lib/ui/screen-components/home/orders/main/item-details";
import AccordionItem from "@/lib/ui/useable-components/accordian";
import {
  Button,
  DText,
  Icon,
  IconButton,
  OrderTracker,
  SheetRibbon,
  StatusPill,
  formatPrice,
  useDastras,
} from "@/lib/ui/dastras";
import { map_styles } from "@/lib/utils/constants/order-details";
import { callNumber, linkToMapsApp, orderLandmark } from "@/lib/utils/methods";
import { canDeliverOrderForMode, canPickupOrderForMode, isNewOrderForMode } from "@/lib/utils/order-state";

import { isValidCoordinate } from "./coordinates";

const { height } = Dimensions.get("window");

type Detail = ReturnType<typeof useOrderDetail>;
type OrderSheetProps = Pick<Detail, "restaurantAddressPin" | "tab"> & {
  order: NonNullable<Detail["order"]>;
  onDelivered: (orderId: string) => void;
};

// The bottom sheet: order summary, addresses, payment and the one action the courier can take now.
export function OrderSheet({ order, tab, restaurantAddressPin, onDelivered }: OrderSheetProps) {
  const bottomSheetRef = useRef<BottomSheet>(null);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useDastras();
  const { t } = useTranslation();
  const { mode } = useRiderMode();
  const riderOrdersQuery =
    mode === RIDER_SERVER_MODES.SINGLE
      ? SINGLE_VENDOR_RIDER_ORDERS
      : RIDER_ORDERS;
  const { userId } = useUserContext();
  const { markChatRead } = useChatNotifications();
  const unreadChat = useUnreadChat(order?._id ?? "");
  const landmark = orderLandmark(order?.deliveryAddress);
  const { mutateAssignOrder, mutateOrderStatus, loadingAssignOrder, loadingOrderStatus } =
    useDetails(order);

  const trackerStep =
    order?.orderStatus === "DELIVERED"
      ? 3
      : order?.orderStatus === "PICKED"
        ? 1
        : 0;

  return (
        <BottomSheet
          ref={bottomSheetRef}
          index={0} // Initially, the sheet starts at 50% height (snap point 0)
          snapPoints={["50%"]} // Snap points: 50%
          backgroundStyle={map_styles.backgroundStyle} // Optional, to style the background
          animateOnMount={true} // Ensure that the initial animation is applied
          handleIndicatorStyle={{
            backgroundColor: "transparent",
          }}
          enableDynamicSizing
          enableOverDrag={false}
          maxDynamicContentSize={height * 0.8} // Set a maximum dynamic content size (optional)
        >
          <BottomSheetView
            className="flex-1 overflow-hidden"
            style={{
              backgroundColor: c.surfaceRaised,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
            }}
          >
            <SheetRibbon />
            <BottomSheetScrollView
              showsVerticalScrollIndicator={false}
              style={{ backgroundColor: c.surfaceRaised }}
              contentContainerStyle={{
                paddingHorizontal: 16,
                paddingTop: 20,
                paddingBottom: insets.bottom + 16,
                gap: 16,
              }}
            >
              <View className="flex-row items-center justify-between gap-3">
                <View style={{ flex: 1 }}>
                  <DText variant="h2" numberOfLines={2}>
                    {order?.restaurant?.name ?? "-"}
                  </DText>
                  <DText variant="caption" color="inkMuted" selectable>
                    {t("Order ID")}
                    {order?.orderId ?? "-"}
                  </DText>
                </View>
                <StatusPill label={t(order?.orderStatus ?? "")} tone="blue" />
              </View>

              {tab !== "new_orders" && (
                <OrderTracker
                  current={trackerStep}
                  steps={[
                    { label: t("Order assigned"), icon: "bag" },
                    { label: t("Order picked up"), icon: "bowl" },
                    { label: t("Delivered"), icon: "home" },
                  ]}
                />
              )}

              {/* Restaurant */}
              <View className="flex-row items-center gap-3">
                <View style={{ flex: 1 }}>
                  <DText variant="label" color="inkMuted">
                    {t("Pickup Address")}
                  </DText>
                  <DText variant="bodyStrong">
                    {order?.restaurant?.address ?? "-"}
                  </DText>
                </View>
                {isValidCoordinate(restaurantAddressPin?.location) && (
                  <IconButton
                    icon="pin"
                    label={t("Open in Maps")}
                    variant="blue"
                    onPress={() =>
                      linkToMapsApp(
                        restaurantAddressPin.location,
                        restaurantAddressPin.label,
                      )
                    }
                  />
                )}
              </View>

              {/* Customer */}
              <View className="flex-row items-center gap-3">
                <View style={{ flex: 1 }}>
                  <DText variant="label" color="inkMuted">
                    {t("Delivery Address")}
                  </DText>
                  <DText variant="bodyStrong">
                    {order?.deliveryAddress?.deliveryAddress ?? "-"}
                  </DText>
                  {!!landmark && (
                    <DText variant="caption">
                      {t("Landmark")}: {landmark}
                    </DText>
                  )}
                  {!!order?.instructions?.trim() && (
                    <DText variant="caption">
                      {t("Order comment")}: {order.instructions}
                    </DText>
                  )}
                  {!!order?.user?.name && (
                    <DText variant="caption" color="inkMuted">
                      {order.user.name}
                    </DText>
                  )}
                </View>
                {!!order?.user?.phone && (
                  <IconButton
                    icon="phone"
                    label={t("Contact Customer")}
                    variant="blue"
                    onPress={() => callNumber(order.user.phone)}
                  />
                )}
                {tab === "processing" && (
                  <IconButton
                    icon="chat"
                    label={t("Chat")}
                    variant="blue"
                    badge={
                      unreadChat?.count
                        ? unreadChat.count > 99
                          ? "99+"
                          : unreadChat.count
                        : undefined
                    }
                    onPress={() => {
                      if (order?._id) markChatRead(order._id);
                      router.push({
                        pathname: "/chat",
                        params: {
                          phoneNumber: order?.user?.phone,
                          orderId: order?.orderId,
                          id: order?._id,
                        },
                      });
                    }}
                  />
                )}
              </View>

              {/* Payment: cash to the courier */}
              <View
                className="flex-row items-center justify-between rounded-2xl p-3"
                style={{ backgroundColor: c.surfaceSunken }}
              >
                <View className="flex-row items-center gap-2" style={{ flex: 1 }}>
                  <Icon name="cash" size={20} color={c.inkMuted} />
                  <DText variant="caption" color="inkMuted">
                    {order?.paymentStatus === "PAID"
                      ? t("Paid")
                      : t("Collect cash")}
                  </DText>
                </View>
                <DText variant="price">
                  {formatPrice(Number(order?.orderAmount) || 0)}
                </DText>
              </View>

              <AccordionItem title={t("Order Details")}>
                <ItemDetails orderData={order} tab={tab} />
              </AccordionItem>

              {/* Main action: one primary button */}
              {tab === "processing" && canPickupOrderForMode(order, mode) && (
                <Button
                  label={t("Pick up")}
                  variant="primary"
                  size="lg"
                  block
                  loading={loadingOrderStatus}
                  disabled={loadingOrderStatus}
                  onPress={() =>
                    mutateOrderStatus({
                      variables: { id: order?._id, status: "PICKED" },
                    })
                  }
                />
              )}

              {tab == "processing" && canDeliverOrderForMode(order, mode) && (
                <Button
                  label={t("Delivered it")}
                  variant="primary"
                  size="lg"
                  block
                  loading={loadingOrderStatus}
                  disabled={loadingOrderStatus}
                  onPress={() => {
                    const isUnpaid = order?.paymentStatus !== "PAID";
                    const amountNote = isUnpaid
                      ? `\n\n${t("Confirm you have collected")} ${formatPrice(Number(order?.orderAmount) || 0)}.`
                      : "";
                    Alert.alert(
                      t("Mark as Delivered?"),
                      `${t("This completes the order and cannot be undone.")}${amountNote}`,
                      [
                        { text: t("Cancel"), style: "cancel" },
                        {
                          text: t("Mark as Delivered"),
                          onPress: async () => {
                            await mutateOrderStatus({
                              variables: {
                                id: order?._id,
                                status: "DELIVERED",
                              },
                              onCompleted: () => {
                                onDelivered(order?.orderId);
                              },
                            });
                          },
                        },
                      ],
                    );
                  }}
                />
              )}

              {tab === "new_orders" && isNewOrderForMode(order, mode) && (
                <Button
                  label={t("Assign me")}
                  variant="primary"
                  size="lg"
                  block
                  loading={loadingAssignOrder}
                  disabled={loadingAssignOrder}
                  onPress={() =>
                    mutateAssignOrder({
                      variables: { id: order?._id },
                      refetchQueries: [
                        {
                          query: riderOrdersQuery,
                          variables: { userId: userId },
                        },
                      ],
                    })
                  }
                />
              )}
            </BottomSheetScrollView>
          </BottomSheetView>
        </BottomSheet>
  );
}
