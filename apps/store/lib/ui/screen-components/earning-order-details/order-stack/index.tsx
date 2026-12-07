// Interfaces
import { IStoreEarningsOrderProps } from "@/lib/utils/interfaces/rider-earnings.interface";
import { useTranslation } from "react-i18next";

// Core
import { View } from "react-native";

// Kit
import { Card, DText, StatusPill, formatPrice } from "@/lib/ui/dastras";

export default function OrderStack({
  orderId,
  amount,
  isLast,
}: IStoreEarningsOrderProps) {
  const { t } = useTranslation();
  return (
    <Card style={{ marginBottom: isLast ? 100 : 0 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <DText variant="bodyStrong" numberOfLines={1}>
            {t("Order ID")}
            {orderId.substring(0, 8)}
          </DText>
          <DText variant="caption" color="inkMuted">
            {t("Payment")}
          </DText>
        </View>
        <View style={{ alignItems: "flex-end", gap: 6 }}>
          <StatusPill label={t("Completed")} tone="blue" icon="check" />
          <DText variant="price">{formatPrice(amount)}</DText>
        </View>
      </View>
    </Card>
  );
}
