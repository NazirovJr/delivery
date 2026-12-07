// Interfaces
import { IEarningStackProps } from "@/lib/utils/interfaces/earning.interface";

// Core
import { View } from "react-native";
import { useTranslation } from "react-i18next";

import { formatDayKey } from "@/lib/utils/methods/date-time";

// Kit
import { DText, Icon, Press, formatPrice, useDastras } from "@/lib/ui/dastras";

export default function EarningStack({
  date,
  earning,
  setModalVisible,
  _id,
  earningsArray,
  totalDeliveries,
  totalOrderAmount,
  isFirst = false,
  isLast = false,
}: IEarningStackProps) {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();

  // Handlers
  function handleForwardPress() {
    setModalVisible({
      bool: true,
      _id: _id,
      date: date,
      earningsArray: earningsArray,
      totalEarningsSum: earning,
      totalDeliveries: totalDeliveries,
      totalOrderAmount: totalOrderAmount,
    });
  }

  // Rows join into one grouped card: only the outer corners are rounded.
  return (
    <Press
      onPress={handleForwardPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: c.surfaceRaised,
        borderBottomColor: c.line,
        borderBottomWidth: isLast ? 0 : 1,
        borderTopLeftRadius: isFirst ? 16 : 0,
        borderTopRightRadius: isFirst ? 16 : 0,
        borderBottomLeftRadius: isLast ? 16 : 0,
        borderBottomRightRadius: isLast ? 16 : 0,
        minHeight: 76,
        paddingHorizontal: 16,
        paddingVertical: 13,
      }}
    >
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: 12,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.blueSoft,
        }}
      >
        <Icon name="clock" size={21} color={c.blue} />
      </View>
      <View style={{ flex: 1 }}>
        <DText variant="bodyStrong">{formatDayKey(String(date))}</DText>
        <DText variant="caption" color="inkMuted">
          {t("Total Earnings")}
        </DText>
      </View>
      <DText variant="price" numberOfLines={1} style={{ maxWidth: 140 }}>
        {formatPrice(earning)}
      </DText>
      <Icon name="chevron-right" size={20} color={c.inkMuted} />
    </Press>
  );
}
