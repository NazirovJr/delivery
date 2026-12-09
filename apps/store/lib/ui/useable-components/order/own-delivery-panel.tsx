import { Button, DText, formatPrice, useDastras } from "@/lib/ui/dastras";
import { IOrder } from "@/lib/utils/interfaces/order.interface";
import { linkToMapsApp } from "@/lib/utils/methods";
import { cashToCollect } from "@/lib/utils/methods/order-groups";
import { Linking, View } from "react-native";
import { useTranslation } from "react-i18next";

// Replaces "waiting for a courier" when the place delivers with its own couriers.
export default function OwnDeliveryPanel({ order }: { order: IOrder }) {
  const { c } = useDastras();
  const { t } = useTranslation();
  const address = order.deliveryAddress?.deliveryAddress || order.deliveryAddress?.label || "—";
  const landmark = order.deliveryAddress?.details?.trim();
  const name = order.recipientName?.trim() || order.user?.name;
  const phone = order.user?.phone;
  const [longitude, latitude] = order.deliveryAddress?.location?.coordinates ?? [];
  const canRoute = Number.isFinite(latitude) && Number.isFinite(longitude);

  return (
    <View style={{ backgroundColor: c.blueSoft, borderRadius: 12, gap: 6, marginTop: 8, padding: 12 }}>
      <DText variant="label" color="inkMuted">{t("Address")}</DText>
      <DText variant="bodyStrong">{address}</DText>
      {!!landmark && landmark !== address && (
        <DText color="inkMuted">{t("Landmark")}: {landmark}</DText>
      )}
      {!!name && <DText>{name}</DText>}
      {!!phone && <DText selectable>{phone}</DText>}
      <DText variant="bodyStrong" color="blue">
        {t("Collect from customer: {{sum}}", { sum: formatPrice(cashToCollect(order)) })}
      </DText>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
        {!!phone && (
          <Button
            label={t("Call")}
            variant="secondary"
            size="sm"
            onPress={() => void Linking.openURL(`tel:${phone}`)}
          />
        )}
        {canRoute && (
          <Button
            label={t("Route")}
            variant="secondary"
            size="sm"
            onPress={() => linkToMapsApp({ latitude, longitude }, address)}
          />
        )}
      </View>
    </View>
  );
}
