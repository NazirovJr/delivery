import { Ionicons } from "@expo/vector-icons";
import { Image, StyleSheet, TouchableOpacity, View } from "react-native";
import { useTranslation } from "react-i18next";

import { DText, formatPrice, space, useDastras } from "@/lib/ui/dastras";
import { Item } from "@/lib/utils/interfaces/order.interface";
import { itemLineTotal } from "@/lib/utils/methods/order-sub-total";
import { InstructionCard, styles } from "./order-card-presentation";

interface OrderItemProps {
  hasDivider: boolean;
  item: Item;
  onToggleDetails: (itemId: string) => void;
  showDetails: boolean;
}

const OrderItem = ({
  hasDivider,
  item,
  onToggleDetails,
  showDetails,
}: OrderItemProps) => {
  const { c } = useDastras();
  const { t } = useTranslation();
  const variation = item.variation || {};
  const hasDetails = Boolean(variation.title || item.addons?.length);

  return (
    <View
      style={[
        styles.itemRow,
        hasDivider && {
          borderBottomColor: `${c.ink}14`,
          borderBottomWidth: StyleSheet.hairlineWidth,
        },
      ]}
    >
      <View
        style={[
          styles.itemImage,
          { backgroundColor: c.blueSoft },
        ]}
      >
        <Ionicons
          color={c.blue}
          name="restaurant-outline"
          size={24}
          style={styles.itemImagePlaceholder}
        />
        <Image
          accessibilityLabel={item.title}
          src={item.image}
          style={styles.itemImage}
        />
      </View>

      <View style={styles.itemContent}>
        <View style={styles.itemHeadingRow}>
          <DText variant="bodyStrong" style={{ flex: 1 }}>
              <DText variant="bodyStrong" color="blue">
                {`${item.quantity}× `}
              </DText>
              {item.title}
            </DText>
          <DText
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            numberOfLines={1}
            variant="bodyStrong"
            style={{ fontVariant: ["tabular-nums"], marginStart: space[3] }}
          >
            {formatPrice(itemLineTotal(item))}
          </DText>
        </View>

        {!!item.description && (
          <DText variant="caption" color="inkMuted" style={{ marginTop: 3 }}>
            {item.description}
          </DText>
        )}
        <InstructionCard instructions={item.specialInstructions} compact />

        {hasDetails && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ expanded: showDetails }}
            onPress={() => onToggleDetails(item._id)}
            style={styles.detailsButton}
          >
            <DText variant="label" color="blue">
              {showDetails ? t("Hide Details") : t("Show Details")}
            </DText>
            <Ionicons
              color={c.blue}
              name={showDetails ? "chevron-up" : "chevron-down"}
              size={16}
            />
          </TouchableOpacity>
        )}

        {showDetails && (
          <View style={styles.detailsContent}>
            {variation.title && (
              <View style={styles.detailLine}>
                <DText variant="caption" color="inkMuted" style={{ flex: 1 }}>
                  {variation.title}
                </DText>
                <DText variant="label">
                  {formatPrice(variation.price ?? 0)}
                </DText>
              </View>
            )}

            {item.addons?.flatMap((addon) =>
              addon.options?.map((option) => (
                <View key={option._id} style={styles.detailLine}>
                  <DText variant="caption" color="inkMuted" style={{ flex: 1 }}>
                    {option.title}
                  </DText>
                  <DText variant="caption">
                    {`+${formatPrice(option.price ?? 0)}`}
                  </DText>
                </View>
              )),
            )}
          </View>
        )}
      </View>
    </View>
  );
};

export default OrderItem;
