import BottomSheet, { BottomSheetScrollView, BottomSheetView } from "@gorhom/bottom-sheet";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Dimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { fmtTime } from "@dastras/core";
import { fmtScheduledAt } from "@/lib/utils/scheduled-time";
import { RIDER_ORDERS, SINGLE_VENDOR_RIDER_ORDERS } from "@/lib/apollo/queries";
import { useConfiguration } from "@/lib/context/global/configuration.context";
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
import { getOrderActions } from "@/lib/utils/order-actions";
import { getOrderContacts } from "@/lib/utils/order-contacts";
import { formatRatingSummary } from "@/lib/utils/ratings";
import { canSetPurchase, errandLabel, getPickupPoint, isErrand, needsPurchase, payerLabel, purchaseBreakdown } from "@/lib/utils/errand";
import { amountToCollect, transferActions, transferHint, transferPill } from "@/lib/utils/cash";
import { OrderFeedback } from "@/lib/ui/ratings/OrderFeedback";
import { canDeliverOrderForMode, canPickupOrderForMode, isNewOrderForMode } from "@/lib/utils/order-state";

import { isValidCoordinate } from "./coordinates";
import { ChangeBox } from "./change-box";
import { PurchaseBox } from "./purchase-box";
import { ConfirmSheet } from "./confirm-sheet";
import { ReleaseSheet } from "./release-sheet";
import { TransferSheet } from "./transfer-sheet";
import { VoiceNoteButton } from "./voice-note-button";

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
  const { t, i18n } = useTranslation();
  const { mode } = useRiderMode();
  const riderOrdersQuery =
    mode === RIDER_SERVER_MODES.SINGLE
      ? SINGLE_VENDOR_RIDER_ORDERS
      : RIDER_ORDERS;
  const { userId } = useUserContext();
  const { markChatRead } = useChatNotifications();
  const unreadChat = useUnreadChat(order?._id ?? "");
  const landmark = orderLandmark(order?.deliveryAddress);
  const {
    mutateAssignOrder,
    mutateOrderStatus,
    mutateMarkOrder,
    mutateReleaseOrder,
    mutateMarkTransfer,
    mutateUnmarkTransfer,
    mutateSetPurchase,
    loadingSetPurchase,
    loadingMarkTransfer,
    loadingUnmarkTransfer,
    loadingAssignOrder,
    loadingOrderStatus,
    loadingMarkOrder,
    loadingReleaseOrder,
  } = useDetails(order);
  const configuration = useConfiguration();
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [deliverOpen, setDeliverOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const actions = getOrderActions(order);
  const contacts = getOrderContacts(order);
  const customerRating = formatRatingSummary(order.customerRating);
  const busy = loadingOrderStatus || loadingMarkOrder || loadingReleaseOrder || loadingMarkTransfer || loadingUnmarkTransfer || loadingSetPurchase;
  const transfer = transferActions(order, configuration.transferEnabled);
  const toCollect = amountToCollect(order);
  const pill = transferPill(order);
  const hint = transferHint(order);
  const errand = isErrand(order);
  const kindLabel = errandLabel(order);
  const pickup = getPickupPoint(order);
  const breakdown = purchaseBreakdown(order);
  const awaitingPurchase = needsPurchase(order);
  const payer = payerLabel(order.payer);
  const paidByTransfer = order.transferStatus === "PENDING" || order.transferStatus === "CONFIRMED";

  const callOffice = () => {
    const phone = configuration?.officePhone?.trim();
    if (!phone) {
      Alert.alert(t("Office phone is not set"));
      return;
    }
    callNumber(phone);
  };

  const confirmNoAnswer = () =>
    Alert.alert(t("Customer is not answering?"), t("The customer will get an SMS and the office will be notified."), [
      { text: t("Cancel"), style: "cancel" },
      {
        text: t("Confirm"),
        onPress: () => mutateMarkOrder({ variables: { id: order._id, mark: "NO_ANSWER" } }),
      },
    ]);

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
                    {errand && kindLabel ? t(kindLabel) : (order?.restaurant?.name ?? "-")}
                  </DText>
                  <DText variant="caption" color="inkMuted" selectable>
                    {t("Order ID")}
                    {order?.orderId ?? "-"}
                  </DText>
                </View>
                <StatusPill label={t(order?.orderStatus ?? "")} tone="blue" />
              </View>

              {tab === "processing" && actions.showReadyBanner && (
                <View
                  className="flex-row items-center gap-2 rounded-2xl p-3"
                  style={{ backgroundColor: c.saffronSoft }}
                >
                  <Icon name="check" size={20} color={c.ink} />
                  <DText variant="bodyStrong" style={{ flex: 1 }}>
                    {t("Order is ready, you can pick it up")}
                  </DText>
                </View>
              )}

              {!!order?.scheduledFor && (
                <View
                  className="flex-row items-center gap-2 rounded-2xl p-3"
                  style={{ backgroundColor: c.blueSoft }}
                >
                  <Icon name="clock" size={20} color={c.blue} />
                  <DText variant="bodyStrong" color="blue" style={{ flex: 1 }}>
                    {t("Deliver {{when}}", {
                      when: fmtScheduledAt(order.scheduledFor, { t, lang: i18n.language }),
                    })}
                  </DText>
                </View>
              )}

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

              {errand && (
                <View className="gap-1 rounded-2xl p-3" style={{ backgroundColor: c.surfaceSunken }}>
                  <DText variant="label" color="inkMuted">
                    {order.kind === "SHOPPING" ? t("Shopping list") : t("Parcel details")}
                  </DText>
                  <DText variant="h3" selectable>
                    {order.errandDetails?.trim() || "-"}
                  </DText>
                  {!!order.errandBudget && (
                    <DText variant="bodyStrong">
                      {t("Approximate amount")}: {formatPrice(order.errandBudget)}
                    </DText>
                  )}
                </View>
              )}

              {/* Pickup point: the restaurant, or the errand's own point */}
              <View className="flex-row items-center gap-3">
                <View style={{ flex: 1 }}>
                  <DText variant="label" color="inkMuted">
                    {errand && order.kind === "SHOPPING" ? t("Where to buy") : t("Pickup Address")}
                  </DText>
                  <DText variant="bodyStrong">
                    {errand ? (pickup.anywhere ? t("Buy anywhere convenient") : pickup.address || "-") : (order?.restaurant?.address ?? "-")}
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
                  {!!order?.deliveryAreaTitle && (
                    <DText variant="caption">
                      {t("Delivery area")}: {order.deliveryAreaTitle}
                    </DText>
                  )}
                  {!!landmark && (
                    <DText variant="caption">
                      {t("Landmark")}: {landmark}
                    </DText>
                  )}
                  {!!order?.deliveryAddress?.voiceUrl && (
                    <VoiceNoteButton url={order.deliveryAddress.voiceUrl} refetch={riderOrdersQuery} />
                  )}
                  {!!order?.instructions?.trim() && (
                    <DText variant="caption">
                      {t("Order comment")}: {order.instructions}
                    </DText>
                  )}
                  {contacts.hasRecipient ? (
                    <DText variant="bodyStrong">
                      {t("Recipient")}: {[contacts.recipientName, contacts.recipientPhone].filter(Boolean).join(", ")}
                    </DText>
                  ) : (
                    !!contacts.customerName && (
                      <DText variant="caption" color="inkMuted">
                        {contacts.customerName}
                      </DText>
                    )
                  )}
                  {!!customerRating && (
                    <DText variant="caption" color="inkMuted">
                      {t("Customer rating")}: {customerRating}
                    </DText>
                  )}
                  {contacts.isOffice && (
                    <View className="flex-row mt-1">
                      <StatusPill label={t("Phone order")} tone="saffron" icon="phone" />
                    </View>
                  )}
                  {contacts.isOffice && (
                    <DText variant="caption" color="inkMuted">
                      {t("The customer may not have the app, call them")}
                    </DText>
                  )}
                </View>
                {!!contacts.callPhone && (
                  <IconButton
                    icon="phone"
                    label={contacts.hasRecipient ? t("Call recipient") : t("Contact Customer")}
                    variant="blue"
                    onPress={() => callNumber(contacts.callPhone)}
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

              {contacts.hasRecipient && (
                <View className="flex-row items-center gap-3">
                  <View style={{ flex: 1 }}>
                    <DText variant="caption" color="inkMuted">
                      {t("Ordered by")}: {contacts.customerName || "-"}
                    </DText>
                  </View>
                  {!!contacts.customerPhone && contacts.customerPhone !== contacts.callPhone && (
                    <IconButton
                      icon="phone"
                      label={t("Contact Customer")}
                      variant="ghost"
                      onPress={() => callNumber(contacts.customerPhone)}
                    />
                  )}
                </View>
              )}

              {/* Payment: cash to the courier */}
              <View
                className="flex-row items-center justify-between rounded-2xl p-3"
                style={{ backgroundColor: c.surfaceSunken }}
              >
                <View className="flex-row items-center gap-2" style={{ flex: 1 }}>
                  <Icon name="cash" size={20} color={c.inkMuted} />
                  <View style={{ flex: 1 }}>
                    <DText variant="caption" color="inkMuted">
                      {paidByTransfer
                        ? t("Paid by transfer")
                        : order?.paymentStatus === "PAID"
                          ? t("Paid")
                          : t("Collect cash")}
                    </DText>
                    {contacts.hasRecipient && order?.paymentStatus !== "PAID" && !paidByTransfer && (
                      <DText variant="caption" color="inkMuted">
                        {t("The recipient pays")}
                      </DText>
                    )}
                  </View>
                </View>
                <DText variant="price">
                  {formatPrice(toCollect)}
                </DText>
              </View>

              {!!breakdown && (
                <DText variant="bodyStrong">
                  {t("Shopping")} {formatPrice(breakdown.purchase)} + {t("delivery")} {formatPrice(breakdown.delivery)} ={" "}
                  {formatPrice(breakdown.total)}
                </DText>
              )}

              {order.kind === "SHOPPING" && (
                <DText variant="caption" color="inkMuted">
                  {t("You pay for the shopping with your own money, the customer returns it with the delivery. Only the delivery goes to the company cash.")}
                </DText>
              )}

              {order.kind === "PARCEL" && !!payer && (
                <DText variant="bodyStrong">{t(payer)}</DText>
              )}

              {tab === "processing" && canSetPurchase(order) && (
                <PurchaseBox
                  saved={order.purchaseAmount}
                  max={configuration?.errandMaxPurchase}
                  loading={loadingSetPurchase}
                  onSave={(amount) => mutateSetPurchase({ variables: { id: order._id, amount } })}
                />
              )}

              {tab === "processing" && <ChangeBox key={order._id} order={order} />}

              {!!pill && (
                <View className="flex-row flex-wrap items-center gap-2">
                  <StatusPill label={t(pill.label)} tone={pill.tone} icon="cash" />
                  {!!hint && (
                    <DText variant="bodyStrong" style={{ flex: 1 }}>
                      {t(hint)}
                    </DText>
                  )}
                </View>
              )}

              {!errand && (
                <AccordionItem title={t("Order Details")}>
                  <ItemDetails orderData={order} tab={tab} />
                </AccordionItem>
              )}

              {/* Main action: one primary button */}
              {tab === "processing" && canPickupOrderForMode(order, mode) && (
                <Button
                  label={t("Pick up")}
                  variant="primary"
                  size="lg"
                  block
                  loading={loadingOrderStatus}
                  disabled={busy}
                  onPress={() =>
                    mutateOrderStatus({
                      variables: { id: order?._id, status: "PICKED" },
                    })
                  }
                />
              )}

              {tab === "processing" && actions.canMarkArrived && (
                <Button
                  label={t("I am here")}
                  variant="secondary"
                  size="lg"
                  block
                  loading={loadingMarkOrder}
                  disabled={busy}
                  onPress={() => mutateMarkOrder({ variables: { id: order._id, mark: "ARRIVED" } })}
                />
              )}

              {tab === "processing" && !!order.arrivedAt && order.orderStatus === "PICKED" && (
                <DText variant="caption" color="inkMuted">
                  {t("You have been here since")} {fmtTime(order.arrivedAt)}
                </DText>
              )}

              {tab === "processing" && transfer.canMark && (
                <Button
                  label={t("The customer pays by transfer")}
                  variant="secondary"
                  size="lg"
                  block
                  icon="cash"
                  disabled={busy}
                  onPress={() => setTransferOpen(true)}
                />
              )}

              {tab === "processing" && transfer.canUnmark && (
                <Button
                  label={t("Cancel the transfer mark")}
                  variant="secondary"
                  size="lg"
                  block
                  loading={loadingUnmarkTransfer}
                  disabled={busy}
                  onPress={() => mutateUnmarkTransfer({ variables: { id: order._id } })}
                />
              )}

              {tab === "processing" && actions.canMarkNoAnswer && (
                <Button
                  label={t("Customer is not answering")}
                  variant="secondary"
                  size="lg"
                  block
                  loading={loadingMarkOrder}
                  disabled={busy}
                  onPress={confirmNoAnswer}
                />
              )}

              {tab === "processing" && actions.noAnswerSent && (
                <View className="gap-3 rounded-2xl p-3" style={{ backgroundColor: c.saffronSoft }}>
                  <DText variant="bodyStrong">
                    {t("The office is notified. Wait and call the office if the customer does not come out.")}
                  </DText>
                  <Button label={t("Call the office")} variant="secondary" icon="phone" block onPress={callOffice} />
                </View>
              )}

              {tab == "processing" && canDeliverOrderForMode(order, mode) && awaitingPurchase && (
                <DText variant="caption" color="inkMuted">
                  {t("Enter the purchase amount first, then you can mark the order as delivered")}
                </DText>
              )}

              {tab == "processing" && canDeliverOrderForMode(order, mode) && (
                <Button
                  label={t("Delivered it")}
                  variant="primary"
                  size="lg"
                  block
                  loading={loadingOrderStatus}
                  disabled={busy || awaitingPurchase}
                  onPress={() => {
                    setDeliverOpen(true);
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
              {tab !== "new_orders" && <OrderFeedback order={order} />}

              {tab === "processing" && actions.canRelease && (
                <Button
                  label={t("Give up the order")}
                  variant="ghost"
                  block
                  disabled={busy}
                  onPress={() => setReleaseOpen(true)}
                  style={{ marginTop: 16 }}
                />
              )}
            </BottomSheetScrollView>
          </BottomSheetView>
          <TransferSheet
            visible={transferOpen}
            loading={loadingMarkTransfer}
            amount={Number(order?.amountToCollect ?? order?.orderAmount) || 0}
            configuration={configuration}
            onClose={() => setTransferOpen(false)}
            onConfirm={async () => {
              const result = await mutateMarkTransfer({ variables: { id: order._id } });
              if (result?.data?.riderMarkTransfer) setTransferOpen(false);
            }}
          />
          <ConfirmSheet
            visible={deliverOpen}
            loading={loadingOrderStatus}
            title={t("Mark as Delivered?")}
            message={`${t("This completes the order and cannot be undone.")}${
              toCollect > 0 ? `\n\n${t("Confirm you have collected")} ${formatPrice(toCollect)}.` : ""
            }`}
            confirmLabel={t("Mark as Delivered")}
            onClose={() => setDeliverOpen(false)}
            onConfirm={async () => {
              await mutateOrderStatus({
                variables: { id: order?._id, status: "DELIVERED" },
                onCompleted: () => {
                  setDeliverOpen(false);
                  onDelivered(order?.orderId);
                },
                onError: () => setDeliverOpen(false),
              });
            }}
          />
          <ReleaseSheet
            visible={releaseOpen}
            loading={loadingReleaseOrder}
            onClose={() => setReleaseOpen(false)}
            onConfirm={async (reason) => {
              const result = await mutateReleaseOrder({ variables: { id: order._id, reason } });
              if (result?.data?.riderReleaseOrder) setReleaseOpen(false);
            }}
          />
        </BottomSheet>
  );
}
