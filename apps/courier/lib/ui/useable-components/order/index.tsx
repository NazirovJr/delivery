import { memo } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import {
  useChatNotifications,
  useUnreadChat,
} from "@/lib/context/global/chat-notification.context";
import { useLocationValue } from "@/lib/context/global/location.context";
import {
  Button,
  Card,
  DText,
  Icon,
  StatusPill,
  formatDistance,
  formatPrice,
  useDastras,
} from "@/lib/ui/dastras";
import useOrder from "@/lib/hooks/useOrder";
import {
  IOrder,
  IOrderComponentProps,
} from "@/lib/utils/interfaces/order.interface";
import { calculateDistance } from "@/lib/utils/methods/custom-functions";
import { orderLandmark } from "@/lib/utils/methods";
import { getOrderContacts } from "@/lib/utils/order-contacts";
import { amountToCollect as amountToCollectOf } from "@/lib/utils/cash";
import { errandLabel, getPickupPoint, isErrand, purchaseBreakdown } from "@/lib/utils/errand";
import { fmtTime } from "@dastras/core";
import { fmtScheduledAt } from "@/lib/utils/scheduled-time";

const AVERAGE_SPEED_KMH = 25;

const OrderChatButton = memo(
  ({
    _id,
    orderId,
    phone,
  }: {
    _id: string;
    orderId: string;
    phone: string;
  }) => {
    const { t } = useTranslation();
    const { c } = useDastras();
    const router = useRouter();
    const { markChatRead } = useChatNotifications();
    const unreadChat = useUnreadChat(_id);

    const openChat = () => {
      markChatRead(_id);
      router.push({
        pathname: "/chat",
        params: { phoneNumber: phone, orderId, id: _id },
      });
    };

    return (
      <Pressable
        accessibilityRole="button"
        onPress={openChat}
        className="flex-row items-center gap-3 mt-3 min-h-[44px]"
      >
        <View
          className="w-11 h-11 rounded-xl items-center justify-center"
          style={{ backgroundColor: c.blueSoft }}
        >
          <Icon name="chat" size={22} color={c.blue} />
          {!!unreadChat?.count && (
            <View
              className="absolute -top-1 -right-1 min-w-[20px] h-5 rounded-full items-center justify-center px-1"
              style={{ backgroundColor: c.danger }}
            >
              <DText
                variant="label"
                style={{ color: c.surfaceRaised, fontSize: 11 }}
              >
                {unreadChat.count > 99 ? "99+" : unreadChat.count}
              </DText>
            </View>
          )}
        </View>
        <View style={{ flex: 1 }}>
          <DText variant="caption" color="inkMuted">
            {unreadChat?.count ? t("New message") : t("Chat with Customer")}
          </DText>
          <DText variant="bodyStrong" numberOfLines={1}>
            {unreadChat?.preview || t("Start Chat")}
          </DText>
        </View>
        <Icon name="chevron-right" size={18} color={c.inkMuted} />
      </Pressable>
    );
  },
);

const Order = ({
  orderId,
  _id,
  orderStatus,
  restaurant,
  deliveryAddress,
  deliveryAreaTitle,
  instructions,
  paymentMethod,
  transferStatus,
  orderAmount,
  errand,
  paymentStatus,
  acceptedAt,
  readyAt,
  scheduledFor,
  user,
  recipientName,
  recipientPhone,
  source,
  eta,
  tab,
}: IOrderComponentProps) => {
  const { t, i18n } = useTranslation();
  const scheduledWhen = scheduledFor ? fmtScheduledAt(scheduledFor, { t, lang: i18n.language }) : "";
  const contacts = getOrderContacts({ user, recipientName, recipientPhone, source });
  const { c } = useDastras();
  const { mutateAssignOrder, loadingAssignOrder } = useOrder({
    _id,
    acceptedAt,
  } as IOrder);
  const router = useRouter();
  const { location: riderLocation } = useLocationValue();
  const landmark = orderLandmark(deliveryAddress);

  const riderLat = Number(riderLocation?.latitude);
  const riderLng = Number(riderLocation?.longitude);
  const customerLng = Number(deliveryAddress?.location?.coordinates?.[0]);
  const customerLat = Number(deliveryAddress?.location?.coordinates?.[1]);
  const errandKind = !!errand && isErrand(errand);
  const pickup = getPickupPoint({ ...errand, restaurant });
  const restaurantLng = pickup.location?.longitude ?? NaN;
  const restaurantLat = pickup.location?.latitude ?? NaN;

  const hasRiderLocation =
    Number.isFinite(riderLat) &&
    Number.isFinite(riderLng) &&
    (riderLat !== 0 || riderLng !== 0);
  const hasCustomerLocation =
    Number.isFinite(customerLat) && Number.isFinite(customerLng);
  const hasRestaurantLocation =
    Number.isFinite(restaurantLat) && Number.isFinite(restaurantLng);

  let distanceKm: number | null = null;
  if (hasRiderLocation && hasCustomerLocation) {
    distanceKm = calculateDistance(
      riderLat,
      riderLng,
      customerLat,
      customerLng,
    );
  } else if (hasRestaurantLocation && hasCustomerLocation) {
    distanceKm = calculateDistance(
      restaurantLat,
      restaurantLng,
      customerLat,
      customerLng,
    );
  }

  const distanceLabel =
    distanceKm !== null ? formatDistance(distanceKm, { m: t("Unit m"), km: t("Unit km") }) : "—";
  const etaMinutes =
    distanceKm !== null
      ? Math.max(1, Math.round((distanceKm / AVERAGE_SPEED_KMH) * 60))
      : null;
  const backendEtaWindowStart = fmtTime(eta?.windowStartAt);
  const backendEtaWindowEnd = fmtTime(eta?.windowEndAt);
  const backendEtaWindow =
    backendEtaWindowStart && backendEtaWindowEnd
      ? `${backendEtaWindowStart}–${backendEtaWindowEnd}`
      : null;
  const deliveryTimeLabel =
    backendEtaWindow ?? (etaMinutes !== null ? `${etaMinutes} mins` : "—");

  if (
    !orderId ||
    !_id ||
    !orderStatus ||
    !restaurant ||
    !deliveryAddress ||
    !paymentMethod ||
    !orderAmount ||
    !paymentStatus ||
    !acceptedAt
  ) {
    return null;
  }

  const openOrderDetails = () => {
    router.push({
      pathname: "/order-detail",
      params: { itemId: _id, tab },
    });
  };

  const isPaid = paymentStatus === "PAID";
  const amountToCollect = amountToCollectOf({ orderAmount, amountToCollect: errand?.amountToCollect, paymentStatus, transferStatus });
  const breakdown = errand ? purchaseBreakdown({ ...errand, orderAmount }) : null;
  const paidByTransfer = transferStatus === "PENDING" || transferStatus === "CONFIRMED";

  return (
    <Card style={{ marginHorizontal: 16, marginBottom: 12 }}>
      <Pressable
        accessibilityHint={t("Opens order details")}
        accessibilityRole="button"
        onPress={openOrderDetails}
      >
        <View className="flex-row items-start justify-between gap-3">
          <View style={{ flex: 1 }}>
            <DText variant="h3" numberOfLines={2}>
              {errandKind ? t(errandLabel(errand) ?? "") : restaurant.name}
            </DText>
            <DText variant="caption" color="inkMuted" selectable>
              {t("Order ID")}
              {orderId}
            </DText>
          </View>
          <View className="items-end gap-1">
            <StatusPill label={t(orderStatus)} tone="blue" />
            {orderStatus === "ASSIGNED" && !!readyAt && <StatusPill label={t("Ready")} tone="saffron" icon="check" />}
          </View>
        </View>

        <View className="mt-3 gap-2">
          <View className="flex-row items-start gap-2">
            <Icon name="bowl" size={18} color={c.inkMuted} />
            <View style={{ flex: 1 }}>
              <DText variant="label" color="inkMuted">
                {t("Pickup Address")}
              </DText>
              <DText variant="caption" numberOfLines={2}>
                {errandKind ? (pickup.anywhere ? t("Buy anywhere convenient") : pickup.address || "—") : restaurant.address || "—"}
              </DText>
            </View>
          </View>
          <View className="flex-row items-start gap-2">
            <Icon name="home" size={18} color={c.inkMuted} />
            <View style={{ flex: 1 }}>
              <DText variant="label" color="inkMuted">
                {t("Delivery Address")}
              </DText>
              <DText variant="caption" numberOfLines={2}>
                {deliveryAddress.deliveryAddress || "—"}
              </DText>
              {!!deliveryAreaTitle && (
                <DText variant="caption" color="inkMuted" numberOfLines={1}>
                  {t("Delivery area")}: {deliveryAreaTitle}
                </DText>
              )}
              {!!landmark && (
                <DText variant="caption" color="inkMuted" numberOfLines={2}>
                  {t("Landmark")}: {landmark}
                </DText>
              )}
              {!!instructions?.trim() && (
                <DText variant="caption" color="inkMuted" numberOfLines={2}>
                  {t("Order comment")}: {instructions}
                </DText>
              )}
            </View>
          </View>
          {errandKind && !!errand?.errandDetails?.trim() && (
            <DText variant="caption" numberOfLines={3}>
              {errand.errandDetails.trim()}
            </DText>
          )}
          {errandKind && !!errand?.errandBudget && !breakdown && (
            <DText variant="caption" color="inkMuted">
              {t("Approximate amount")}: {formatPrice(errand.errandBudget)}
            </DText>
          )}
        </View>

        <View className="flex-row flex-wrap gap-2 mt-3">
          {!!scheduledWhen && (
            <StatusPill label={t("Deliver {{when}}", { when: scheduledWhen })} tone="saffron" icon="clock" />
          )}
          <StatusPill label={deliveryTimeLabel} icon="clock" />
          <StatusPill label={distanceLabel} icon="scooter" />
          {contacts.isOffice && <StatusPill label={t("By phone")} tone="saffron" icon="phone" />}
          {contacts.hasRecipient && <StatusPill label={t("For someone else")} />}
        </View>

        <View
          className="flex-row items-center justify-between mt-3 pt-3"
          style={{ borderTopWidth: 1, borderTopColor: c.line }}
        >
          <View style={{ flex: 1 }}>
            <DText variant="caption" color="inkMuted">
              {paidByTransfer ? t("Paid by transfer") : isPaid ? t("Paid") : t("Collect cash")}
            </DText>
            {!!breakdown && !isPaid && !paidByTransfer && (
              <DText variant="caption" color="inkMuted">
                {t("Shopping")} {formatPrice(breakdown.purchase)} + {t("delivery")} {formatPrice(breakdown.delivery)}
              </DText>
            )}
          </View>
          <DText variant="price">
            {formatPrice(amountToCollect)}
          </DText>
        </View>
      </Pressable>

      {["ASSIGNED", "PICKED"].includes(orderStatus) && (
        <OrderChatButton _id={_id} orderId={orderId} phone={user.phone} />
      )}

      {tab === "new_orders" && (
        <Button
          label={t("Assign me")}
          variant="primary"
          block
          loading={loadingAssignOrder}
          disabled={loadingAssignOrder}
          onPress={() => mutateAssignOrder({ variables: { id: _id } })}
          style={{ marginTop: 12 }}
        />
      )}
    </Card>
  );
};

const areOrderPropsEqual = (
  prevProps: IOrderComponentProps,
  nextProps: IOrderComponentProps,
) => {
  const sameRestaurantLocation =
    prevProps.restaurant?.location?.coordinates?.[0] ===
      nextProps.restaurant?.location?.coordinates?.[0] &&
    prevProps.restaurant?.location?.coordinates?.[1] ===
      nextProps.restaurant?.location?.coordinates?.[1];

  const sameDeliveryLocation =
    prevProps.deliveryAddress?.location?.coordinates?.[0] ===
      nextProps.deliveryAddress?.location?.coordinates?.[0] &&
    prevProps.deliveryAddress?.location?.coordinates?.[1] ===
      nextProps.deliveryAddress?.location?.coordinates?.[1];

  return (
    prevProps.tab === nextProps.tab &&
    prevProps._id === nextProps._id &&
    prevProps.orderId === nextProps.orderId &&
    prevProps.orderStatus === nextProps.orderStatus &&
    prevProps.paymentMethod === nextProps.paymentMethod &&
    prevProps.transferStatus === nextProps.transferStatus &&
    prevProps.orderAmount === nextProps.orderAmount &&
    prevProps.errand?.kind === nextProps.errand?.kind &&
    prevProps.errand?.amountToCollect === nextProps.errand?.amountToCollect &&
    prevProps.errand?.purchaseAmount === nextProps.errand?.purchaseAmount &&
    prevProps.errand?.errandDetails === nextProps.errand?.errandDetails &&
    prevProps.errand?.pickupAddress === nextProps.errand?.pickupAddress &&
    prevProps.errand?.errandBudget === nextProps.errand?.errandBudget &&
    prevProps.paymentStatus === nextProps.paymentStatus &&
    prevProps.acceptedAt === nextProps.acceptedAt &&
    prevProps.readyAt === nextProps.readyAt &&
    prevProps.scheduledFor === nextProps.scheduledFor &&
    prevProps.restaurant?.name === nextProps.restaurant?.name &&
    prevProps.restaurant?.address === nextProps.restaurant?.address &&
    prevProps.restaurant?.image === nextProps.restaurant?.image &&
    prevProps.restaurant?.deliveryTime === nextProps.restaurant?.deliveryTime &&
    sameRestaurantLocation &&
    prevProps.deliveryAddress?.deliveryAddress ===
      nextProps.deliveryAddress?.deliveryAddress &&
    sameDeliveryLocation &&
    prevProps.deliveryAreaTitle === nextProps.deliveryAreaTitle &&
    prevProps.user?._id === nextProps.user?._id &&
    prevProps.user?.name === nextProps.user?.name &&
    prevProps.user?.phone === nextProps.user?.phone &&
    prevProps.recipientName === nextProps.recipientName &&
    prevProps.recipientPhone === nextProps.recipientPhone &&
    prevProps.source === nextProps.source
  );
};

export default memo(Order, areOrderPropsEqual);
