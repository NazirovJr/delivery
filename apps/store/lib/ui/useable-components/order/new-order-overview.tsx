import { DText, useDastras } from "@/lib/ui/dastras";
import { IOrder } from "@/lib/utils/interfaces/order.interface";
import { linkToMapsApp } from "@/lib/utils/methods";
import { paymentMethodLabel } from "@/lib/utils/methods/payment-method";
import { fmtDateTimeLong, parseTimestamp } from "@dastras/core";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { useTranslation } from "react-i18next";

interface IOrderFactProps {
  label: string;
  value: string;
  isRTL: boolean;
}

const OrderFact = ({ label, value, isRTL }: IOrderFactProps) => {
  return (
    <View style={{ flex: 1, minWidth: "45%" }}>
      <DText variant="caption" color="inkMuted" align={isRTL ? "right" : "left"}>
        {label}
      </DText>
      <DText variant="bodyStrong" align={isRTL ? "right" : "left"} style={{ marginTop: 2 }}>
        {value}
      </DText>
    </View>
  );
};

const formatDateTime = (value: unknown) => fmtDateTimeLong(value, { withYear: false }) || "—";

const NewOrderOverview = ({ order }: { order: IOrder }) => {
  const { c } = useDastras();
  const { i18n, t } = useTranslation();
  const isRTL = i18n.dir() === "rtl";
  const createdAt = parseTimestamp(order.createdAt);
  const orderDate = parseTimestamp(order.orderDate);
  const isScheduled = Boolean(
    createdAt &&
      orderDate &&
      orderDate.getTime() > createdAt.getTime() + 5 * 60 * 1000,
  );
  const timing = order.scheduledFor
    ? `${t("Scheduled")} · ${formatDateTime(order.scheduledFor)}`
    : isScheduled
      ? `${t("Scheduled")} · ${formatDateTime(order.orderDate)}`
      : t("ASAP");
  const totalItems = order.items.reduce(
    (total, item) => total + (item?.quantity ?? 0),
    0,
  );
  const address =
    order.deliveryAddress?.deliveryAddress ||
    order.deliveryAddress?.label ||
    "—";
  const deliveryInstructions = order.deliveryAddress?.details?.trim();
  const [longitude, latitude] =
    order.deliveryAddress?.location?.coordinates ?? [];
  const canOpenMap =
    !order.isPickedUp &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const openMap = () => {
    if (!canOpenMap) return;
    linkToMapsApp({ latitude, longitude }, address);
  };

  return (
    <View
      style={{
        borderColor: c.line,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderTopWidth: StyleSheet.hairlineWidth,
        gap: 12,
        marginTop: 16,
        paddingVertical: 16,
      }}
    >
      <View
        style={{
          flexDirection: isRTL ? "row-reverse" : "row",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <OrderFact
          label={t("Order received")}
          value={formatDateTime(order.createdAt)}
          isRTL={isRTL}
        />
        <OrderFact label={t("Order timing")} value={timing} isRTL={isRTL} />
        <OrderFact
          label={t("Order type")}
          value={t(order.isPickedUp ? "Pickup Order" : "Delivery Order")}
          isRTL={isRTL}
        />
        <OrderFact
          label={t("Total Items")}
          value={String(totalItems)}
          isRTL={isRTL}
        />
        <OrderFact
          label={t("Customer")}
          value={order.user?.name || "—"}
          isRTL={isRTL}
        />
        {!!order.recipientName?.trim() && (
          <OrderFact label={t("Recipient")} value={order.recipientName.trim()} isRTL={isRTL} />
        )}
        <OrderFact
          label={t("Payment Method")}
          value={paymentMethodLabel(order.paymentMethod, t)}
          isRTL={isRTL}
        />
        <OrderFact
          label={t("Payment status")}
          value={
            order.paymentStatus ? t(order.paymentStatus) : t("(Not paid yet)")
          }
          isRTL={isRTL}
        />
      </View>

      {!order.isPickedUp && (
        <View
          style={{
            borderColor: c.line,
            borderTopWidth: 1,
            paddingTop: 10,
          }}
        >
          <DText variant="caption" color="inkMuted" align={isRTL ? "right" : "left"}>
            {t("Address")}
          </DText>
          <View
            style={{
              alignItems: "center",
              flexDirection: isRTL ? "row-reverse" : "row",
              gap: 12,
              justifyContent: "space-between",
              marginTop: 3,
            }}
          >
            <DText align={isRTL ? "right" : "left"} style={{ flex: 1 }}>
              {address}
            </DText>
            {canOpenMap && (
              <TouchableOpacity
                accessibilityRole="link"
                onPress={openMap}
                style={{ paddingHorizontal: 6, paddingVertical: 8 }}
              >
                <DText variant="label" color="blue">
                  {t("View Map")}
                </DText>
              </TouchableOpacity>
            )}
          </View>
          {deliveryInstructions && deliveryInstructions !== address && (
            <View style={{ marginTop: 8 }}>
              <DText variant="caption" color="inkMuted" align={isRTL ? "right" : "left"}>
                {t("Delivery instructions")}
              </DText>
              <DText align={isRTL ? "right" : "left"} style={{ marginTop: 2 }}>
                {deliveryInstructions}
              </DText>
            </View>
          )}
        </View>
      )}
    </View>
  );
};

export default NewOrderOverview;
