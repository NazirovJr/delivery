import { Button, Card, DText, Icon, StatusPill, formatPrice, useDastras } from "@/lib/ui/dastras";
import { ConfigurationContext } from "@/lib/context/global/configuration.context";
import { MAX_TIME } from "@/lib/utils/constants";
import { IOrder } from "@/lib/utils/interfaces/order.interface";
import { orderSubTotal } from "@/lib/utils/methods";
import { fmtTime, parseTimestamp } from "@dastras/core";
import { getIsAcceptButtonVisible } from "@/lib/utils/methods/gloabl";
import { isWaitingForTime, ownDeliveryStep } from "@/lib/utils/methods/order-groups";
import { fmtScheduledAt } from "@/lib/utils/methods/scheduled-time";
import { ORDER_TYPE } from "@/lib/utils/types";
import { OrderFeedback } from "@/lib/ui/ratings/OrderFeedback";
import { memo, useContext, useEffect, useRef, useState } from "react";
import { Alert, View } from "react-native";
import CountdownTimer from "../custom-timer";
import DeclineOrderDialog from "./decline-order-dialog";
import NewOrderOverview from "./new-order-overview";
import OwnDeliveryPanel from "./own-delivery-panel";
import OrderItem from "./order-item";
import {
  AmountRow,
  InstructionCard,
  styles,
} from "./order-card-presentation";

// Hooks
import { useSoundContext } from "@/lib/context/global/sound.context";
import useCancelOrder from "@/lib/hooks/useCancelOrder";
import useOrderPickedUp from "@/lib/hooks/useOrderPickedUp";
import useOrderDelivered from "@/lib/hooks/useOrderDelivered";
import useOrderReady from "@/lib/hooks/useOrderReady";
import { useTranslation } from "react-i18next";

interface IOrderProps {
  order: IOrder;
  tab: ORDER_TYPE;
  handlePresentModalPress?: (order: IOrder) => void;
  showDetails: Record<string, boolean>;
  onToggleDetails: (itemId: string) => void;
}

const didOrderDetailVisibilityChange = (
  prevShowDetails: Record<string, boolean>,
  nextShowDetails: Record<string, boolean>,
  order: IOrder,
) =>
  order.items?.some(
    (item) => prevShowDetails[item._id] !== nextShowDetails[item._id],
  ) ?? false;

const Order = ({
  order,
  tab,
  handlePresentModalPress,
  showDetails = {},
  onToggleDetails,
}: IOrderProps) => {
  const { c } = useDastras();
  const { silenceRing } = useSoundContext();
  const configuration = useContext(ConfigurationContext);
  const { t, i18n } = useTranslation();
  const { cancelOrder, loading: loadingCancelOrder } = useCancelOrder();
  const { pickedUp, loading: loadingPicked } = useOrderPickedUp();
  const { markReady, loading: loadingReady } = useOrderReady();
  const { markDelivered, loading: loadingDelivered } = useOrderDelivered();
  const [declineOpen, setDeclineOpen] = useState(false);

  // Ref
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // States
  const [isAcceptButtonVisible, setIsAcceptButtonVisible] = useState(
    getIsAcceptButtonVisible(order?.orderDate ?? ""),
  );

  // Timer
  const timeNow = new Date();
  const acceptanceTime = Math.floor(
    ((order ? new Date(order.orderDate).getTime() : 0) - timeNow.getTime()) /
      1000,
  );
  let remainingTime = Math.floor(
    ((order ? new Date(order.createdAt).getTime() : 0) +
      MAX_TIME * 1000 -
      timeNow.getTime()) /
      1000,
  );

  // Preparation Time
  const prep = parseTimestamp(order.preparationTime);
  const diffTime = prep ? prep.getTime() - timeNow.getTime() : 0;
  const totalPrep = diffTime > 0 ? diffTime / 1000 : 0;
  const etaWindowStart = fmtTime(order.eta?.windowStartAt);
  const etaWindowEnd = fmtTime(order.eta?.windowEndAt);
  const etaWindow =
    etaWindowStart && etaWindowEnd ? `${etaWindowStart}–${etaWindowEnd}` : null;

  const decision = !isAcceptButtonVisible
    ? acceptanceTime
    : remainingTime > 0
      ? remainingTime
      : 0;

  if (decision === acceptanceTime) {
    remainingTime = 0;
  }

  // Handlers
  const onCancelOrderHandler = async (reason: string) => {
    await silenceRing();
    await cancelOrder(order._id, reason);
    setDeclineOpen(false);
  };

  const waitingForTime = isWaitingForTime(order);
  const scheduledWhen = order.scheduledFor
    ? fmtScheduledAt(order.scheduledFor, { t, lang: i18n.language })
    : "";
  const canMarkReady =
    ["ACCEPTED", "ASSIGNED"].includes(order.orderStatus ?? "") &&
    !order.readyAt &&
    !waitingForTime;
  const readyTime = fmtTime(order.readyAt);

  const onPickupOrder = () => {
    pickedUp(order._id);
  };
  const ownStep = ownDeliveryStep(order);
  const onOwnDelivered = () =>
    Alert.alert(t("Order delivered to the customer?"), `${t("Order ID")}${order.orderId}`, [
      { text: t("Cancel"), style: "cancel" },
      { text: t("Confirm"), onPress: () => markDelivered(order._id) },
    ]);

  // Use Effects
  useEffect(() => {
    if (!order) return;

    let isSubscribed = true;
    (() => {
      timer.current = setInterval(() => {
        const isAcceptButtonVisible = getIsAcceptButtonVisible(order.orderDate);
        if (isSubscribed) {
          setIsAcceptButtonVisible(isAcceptButtonVisible);
        }
        if (isAcceptButtonVisible) {
          if (timer.current) clearInterval(timer.current);
        }
      }, 10000);
    })();
    return () => {
      if (timer.current) clearInterval(timer.current);
      isSubscribed = false;
    };
  }, [order.orderDate]);

  if (!order || !configuration) {
    return null;
  }

  return (
    <View style={styles.card}>
      <Card
        style={
          order.orderStatus === "PENDING"
            ? { backgroundColor: c.saffronSoft }
            : undefined
        }
      >
        {/* Order identity */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1, paddingEnd: 16 }}>
            <DText variant="h3" selectable style={{ fontVariant: ["tabular-nums"] }}>
              {t("Order ID")}{order?.orderId}
            </DText>
            <DText variant="caption" color="inkMuted" style={{ marginTop: 2 }}>
              {[fmtTime(order.createdAt), `${t("Total Items")}: ${order.items?.reduce((n, i) => n + (i?.quantity ?? 0), 0) ?? 0}`]
                .filter(Boolean)
                .join(" · ")}
            </DText>
            {!!order.recipientName?.trim() && (
              <DText variant="caption" color="inkMuted" style={{ marginTop: 2 }}>
                {t("Recipient")}: {order.recipientName.trim()}
              </DText>
            )}
          </View>
          <View accessibilityLabel={`${t("Status")}: ${t(order?.orderStatus ?? "")}`}>
            <StatusPill label={t(order?.orderStatus ?? "")} tone="blue" />
            {order.source === "OFFICE" && (
              <View style={{ marginTop: 6 }}>
                <StatusPill label={t("By phone")} tone="saffron" />
              </View>
            )}
            {!!order.ownDelivery && (
              <View style={{ marginTop: 6 }}>
                <StatusPill label={t("Our delivery")} tone="blue" />
              </View>
            )}
            {order.readyAt && (
              <View style={{ marginTop: 6 }}>
                <StatusPill
                  label={`${t("Ready")}${readyTime ? ` · ${readyTime}` : ""}`}
                  tone="saffron"
                />
              </View>
            )}
          </View>
        </View>

        {!!scheduledWhen && (order.orderStatus === "PENDING" || waitingForTime) && (
          <View
            style={{
              alignItems: "center",
              backgroundColor: c.blueSoft,
              borderRadius: 12,
              flexDirection: "row",
              gap: 10,
              marginTop: 12,
              padding: 12,
            }}
          >
            <Icon name="clock" size={22} color={c.blue} />
            <DText variant={waitingForTime ? "bodyStrong" : "h3"} color="blue" style={{ flex: 1 }}>
              {waitingForTime
                ? t("Waiting for time · {{when}}", { when: scheduledWhen })
                : t("Scheduled order: {{when}}", { when: scheduledWhen })}
            </DText>
          </View>
        )}

        {order.orderStatus === "PENDING" && <NewOrderOverview order={order} />}

        <InstructionCard instructions={order.instructions} />

        {/* Order Items */}
        <View style={styles.sectionHeader}>
          <DText variant="label" color="inkMuted">
            {t("ORDER")}
          </DText>
          <DText variant="label" color="inkMuted">
            {t("PRICE")}
          </DText>
        </View>

        <View>
          {order?.items
            ?.filter(Boolean)
            .map((item, index, items) => (
              <OrderItem
                key={item._id}
                hasDivider={index < items.length - 1}
                item={item}
                onToggleDetails={onToggleDetails}
                showDetails={Boolean(showDetails[item._id])}
              />
            ))}
        </View>

        {!!order.ownDelivery && ["ACCEPTED", "PICKED"].includes(order.orderStatus ?? "") && (
          <OwnDeliveryPanel order={order} />
        )}

        {order.orderStatus === "ACCEPTED" &&
          !order.isPickedUp &&
          !order.ownDelivery &&
          !waitingForTime &&
          !order.rider?._id && (
            <View
              style={{
                backgroundColor: c.blueSoft,
                borderRadius: 12,
                marginTop: 8,
                padding: 12,
              }}
            >
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Icon name="scooter" size={20} color={c.blue} />
                <View style={{ flex: 1 }}>
                  <DText variant="bodyStrong" color="blue">
                    {t("Waiting for Rider")}
                  </DText>
                  <DText variant="caption" color="inkMuted" style={{ marginTop: 3 }}>
                    {t(
                      "Your order is confirmed. We're waiting for a rider to accept and deliver your order.",
                    )}
                  </DText>
                </View>
              </View>
            </View>
          )}

        {/* Price summary */}
        <View style={styles.amountSection}>
          <AmountRow
            label={t("Sub Total")}
            value={formatPrice(orderSubTotal(order) ?? 0)}
          />
          <AmountRow
            label={t("Tip")}
            value={formatPrice(order?.tipping ?? 0)}
          />
          <AmountRow
            label={t("Tax")}
            value={formatPrice(order?.taxationAmount ?? 0)}
          />
          {order?.discountAmount > 0 && (
            <AmountRow
              label={t("discountAmount")}
              value={formatPrice(order?.discountAmount ?? 0)}
            />
          )}
          {!order?.isPickedUp && (
            <AmountRow
              label={t("Delivery Charges")}
              value={formatPrice(order?.deliveryCharges ?? 0)}
            />
          )}
          <AmountRow
            emphasized
            label={t("Total")}
            value={formatPrice(order?.orderAmount ?? 0)}
          />
        </View>

        {/* New Order */}
        {order?.orderStatus === "PENDING" && (
          <View>
            <View style={styles.actionRow}>
              <Button
                label={t("Decline")}
                variant="danger"
                size="lg"
                onPress={() => setDeclineOpen(true)}
                style={styles.actionButton}
              />
              {handlePresentModalPress && (
                <Button
                  label={t("Accept")}
                  variant="primary"
                  size="lg"
                  onPress={() => handlePresentModalPress(order)}
                  style={styles.actionButton}
                />
              )}
            </View>
            {remainingTime > 0 && (
              <View style={styles.autoDeclineRow}>
                <DText variant="caption" color="inkMuted" style={{ marginBottom: 2 }}>
                  {t("Auto decline in")}
                </DText>
                <CountdownTimer duration={remainingTime} />
              </View>
            )}
          </View>
        )}

        {/* Processing */}
        {["ACCEPTED", "ASSIGNED", "PICKED"].includes(
          order?.orderStatus ?? "",
        ) && (
          <>
            {!waitingForTime && (
              <View style={[styles.fulfillmentSection, { borderColor: c.line }]}>
                <View style={[styles.fulfillmentIcon, { backgroundColor: c.blueSoft }]}>
                  <Icon name="clock" size={22} color={c.blue} />
                </View>
                <View style={{ flex: 1 }}>
                  <DText variant="label" color="inkMuted">
                    {t("Time Left")}
                  </DText>
                  <View style={styles.timerRow}>
                    <CountdownTimer duration={totalPrep} />
                  </View>
                  {!!scheduledWhen && (
                    <DText variant="bodyStrong" style={{ marginTop: 2 }}>
                      {t("Deliver {{when}}", { when: scheduledWhen })}
                    </DText>
                  )}
                  {etaWindow && (
                    <DText variant="caption" color="inkMuted" style={{ marginTop: 2 }}>
                      {t("Estimated delivery")} {etaWindow}
                    </DText>
                  )}
                </View>
              </View>
            )}

            {canMarkReady && (
              <View style={styles.actionRow}>
                <Button
                  label={t("Order Ready")}
                  variant="primary"
                  size="lg"
                  loading={loadingReady}
                  disabled={loadingReady}
                  onPress={() => markReady(order._id)}
                  style={styles.actionButton}
                />
              </View>
            )}

            {ownStep && (
              <View style={styles.actionRow}>
                <Button
                  label={ownStep === "handover" ? t("Handed to courier") : t("Mark as Delivered")}
                  variant="primary"
                  size="lg"
                  loading={ownStep === "handover" ? loadingPicked : loadingDelivered}
                  onPress={ownStep === "handover" ? onPickupOrder : onOwnDelivered}
                  style={styles.actionButton}
                />
              </View>
            )}

            {order.orderStatus === "ACCEPTED" && order.isPickedUp && (
              <View style={styles.actionRow}>
                <Button
                  label={t("Deliver Order to Customer")}
                  variant="primary"
                  size="lg"
                  loading={loadingPicked}
                  onPress={() => onPickupOrder()}
                  style={styles.actionButton}
                />
              </View>
            )}
          </>
        )}

        {order.orderStatus !== "PENDING" && (
          <View style={{ marginTop: 12 }}>
            <OrderFeedback order={order} />
          </View>
        )}
      </Card>
      <DeclineOrderDialog
        isVisible={declineOpen}
        loading={loadingCancelOrder}
        onClose={() => setDeclineOpen(false)}
        onConfirm={onCancelOrderHandler}
      />
    </View>
  );
};

export default memo(Order, (prevProps, nextProps) => {
  if (prevProps.tab !== nextProps.tab) return false;
  if (prevProps.order._id !== nextProps.order._id) return false;
  if (prevProps.order.updatedAt !== nextProps.order.updatedAt) return false;
  if (prevProps.order.orderStatus !== nextProps.order.orderStatus) return false;
  if (prevProps.order.isPickedUp !== nextProps.order.isPickedUp) return false;
  if (prevProps.order.ownDelivery !== nextProps.order.ownDelivery) return false;
  if (prevProps.order.readyAt !== nextProps.order.readyAt) return false;
  if (prevProps.order.releasedAt !== nextProps.order.releasedAt) return false;
  if (prevProps.order.scheduledFor !== nextProps.order.scheduledFor) return false;
  if (prevProps.order.rider?._id !== nextProps.order.rider?._id) return false;
  if (prevProps.order.canRate?.join() !== nextProps.order.canRate?.join()) return false;
  if (prevProps.order.myRatings?.length !== nextProps.order.myRatings?.length) return false;
  if (prevProps.order.preparationTime !== nextProps.order.preparationTime) {
    return false;
  }
  if (prevProps.handlePresentModalPress !== nextProps.handlePresentModalPress) {
    return false;
  }
  if (prevProps.onToggleDetails !== nextProps.onToggleDetails) return false;
  if (
    didOrderDetailVisibilityChange(
      prevProps.showDetails,
      nextProps.showDetails,
      nextProps.order,
    )
  ) {
    return false;
  }

  return true;
});
