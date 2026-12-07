// Hooks
import { DText, Icon, useDastras } from "@/lib/ui/dastras";
import { useContext, useMemo } from "react";
import { useTranslation } from "react-i18next";

// Contexts
import { ConfigurationContext } from "@/lib/context/global/configuration.context";

// Core
import { View } from "react-native";

import { IOrder, Item } from "@/lib/utils/interfaces/order.interface";
import { formatAmount } from "@/lib/utils/methods";

interface ItemDetailsProps {
  orderData: IOrder;
}

const ItemDetails = ({ orderData: order }: ItemDetailsProps) => {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const configuration = useContext(ConfigurationContext);

  const itemAmount = useMemo(() => {
    return order?.items?.reduce((sum: number, item: Item) => {
      return sum + (item.variation?.price ?? 0) * (item.quantity ?? 0);
    }, 0);
  }, [order?.items]);

  if (!order) return null;

  return (
    <View style={{ paddingBottom: 16 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <DText variant="label" color="inkMuted">
          {t("ITEMS AND QUANTITY")}
        </DText>
        <DText variant="label" color="inkMuted">
          {t("PRICE")}
        </DText>
      </View>

      <View style={{ marginTop: 8, gap: 12 }}>
        {order?.items?.map((item: Item) => (
          <View key={item._id} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: c.blueSoft,
              }}
            >
              <Icon name="bowl" size={22} color={c.blue} />
            </View>
            <View style={{ flex: 1 }}>
              <DText variant="bodyStrong">{item?.title ?? "-"}</DText>
              {!!item?.description && (
                <DText variant="caption" color="inkMuted">
                  {item.description}
                </DText>
              )}
              <DText variant="caption" color="blue">
                x{item?.quantity ?? "0"}
              </DText>
            </View>
            <DText variant="price" style={{ fontSize: 15 }}>
              {configuration?.currencySymbol}
              {formatAmount(item.variation?.price)}
            </DText>
          </View>
        ))}
      </View>

      <View style={{ height: 1, marginVertical: 16, backgroundColor: c.line }} />

      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 16 }}>
        <DText variant="h3" color="inkMuted">
          {t("Total")}
        </DText>
        <DText variant="price">
          {configuration?.currencySymbol}
          {formatAmount(itemAmount)}
        </DText>
      </View>
    </View>
  );
};

export default ItemDetails;
