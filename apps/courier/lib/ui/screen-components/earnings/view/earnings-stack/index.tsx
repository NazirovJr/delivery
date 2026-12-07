// Interfaces
import { IEarningStackProps } from "@/lib/utils/interfaces/earning.interface";

// Core
import { View } from "react-native";
import { useTranslation } from "react-i18next";

import { formatDayKey } from "@/lib/utils/methods/date-time";

// Kit
import { Card, DText, Icon, formatPrice, useDastras } from "@/lib/ui/dastras";

export default function EarningStack({
  date,
  earning,
  setModalVisible,
  _id,
  earningsArray,
  tip,
  totalDeliveries,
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
      totalTipsSum: tip,
      totalEarningsSum: earning,
      totalDeliveries: totalDeliveries,
    });
  }
  return (
    <Card onPress={handleForwardPress}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.blueSoft,
          }}
        >
          <Icon name="cash" size={22} color={c.blue} />
        </View>
        <View style={{ flex: 1 }}>
          <DText variant="bodyStrong">{formatDayKey(String(date))}</DText>
          <DText variant="caption" color="inkMuted">
            {t("Total Earnings")}
          </DText>
        </View>
        <DText variant="price" numberOfLines={1}>
          {formatPrice(earning)}
        </DText>
        <Icon name="chevron-right" size={20} color={c.inkMuted} />
      </View>
    </Card>
  );
}
