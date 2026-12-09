import { DText, Icon, formatPrice, useDastras } from "@/lib/ui/dastras";
import { IOrder } from "@/lib/utils/interfaces/order.interface";
import { orderItemsTotal, orderItemTotal } from "@/lib/utils/methods";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

const ItemDetails = ({
  orderData: order,
}: {
  orderData: IOrder;
  tab?: string;
}) => {
  const { c } = useDastras();
  const { t } = useTranslation();

  const itemAmount = useMemo(() => orderItemsTotal(order?.items), [order?.items]);

  if (!order) return null;

  return (
    <View style={{ paddingBottom: 16 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <DText variant="label" color="inkMuted">{t("ITEMS AND QUANTITY")}</DText>
        <DText variant="label" color="inkMuted">{t("PRICE")}</DText>
      </View>

      <View style={{ marginTop: 8, gap: 12 }}>
        {order?.items?.map((item, index) => (
          // @ts-expect-error _id is not declared on order items
          <View key={item._id ?? `${item.title}-${index}`} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.blueSoft }}>
              <Icon name="bowl" size={22} color={c.blue} />
            </View>
            <View style={{ flex: 1 }}>
              <DText variant="bodyStrong">{item?.title ?? "-"}</DText>
              {!!item?.description && <DText variant="caption" color="inkMuted">{item.description}</DText>}
              <DText variant="caption" color="blue">x{item?.quantity ?? "0"}</DText>
              {!!item?.variation?.title && (
                <DText variant="caption" color="inkMuted">
                  {item.variation.title} · {formatPrice(item.variation.price ?? 0)}
                </DText>
              )}
              {item?.addons?.flatMap((addon) =>
                (addon?.options ?? []).map((option) => (
                  <DText key={`${addon._id}-${option._id}`} variant="caption" color="inkMuted">
                    + {option.title} ({formatPrice(option?.price ?? 0)})
                  </DText>
                )),
              )}
            </View>
            <DText variant="price" style={{ fontSize: 15 }}>{formatPrice(orderItemTotal(item))}</DText>
          </View>
        ))}
      </View>

      <View style={{ height: 1, marginVertical: 16, backgroundColor: c.line }} />

      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 16 }}>
        <DText variant="h3" color="inkMuted">{t("Total")}</DText>
        <DText variant="price">{formatPrice(itemAmount ?? 0)}</DText>
      </View>
    </View>
  );
};

export default ItemDetails;
