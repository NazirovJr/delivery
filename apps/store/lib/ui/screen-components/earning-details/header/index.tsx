import { STORE_EARNINGS_GRAPH } from "@/lib/apollo/queries/earnings.query";
import { useUserContext } from "@/lib/context/global/user.context";
import { Card, DText, Spinner, formatPrice, space, useDastras } from "@/lib/ui/dastras";
import { IStoreEarningsResponse } from "@/lib/utils/interfaces/rider-earnings.interface";
import { QueryResult, useQuery } from "@apollo/client";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

export default function EarningDetailsHeader() {
  const { c } = useDastras();
  const { t } = useTranslation();
  const { userId } = useUserContext();

  const { loading: isStoreEarningsLoading, data: storeEarningsData } = useQuery(
    STORE_EARNINGS_GRAPH,
    {
      variables: { storeId: userId ?? "" },
    },
  ) as QueryResult<IStoreEarningsResponse | undefined, { storeId: string }>;

  const totals = useMemo(
    () =>
      (storeEarningsData?.storeEarningsGraph?.earnings ?? []).reduce(
        (summary, earning) => ({
          earnings: summary.earnings + earning.totalEarningsSum,
          totalDeliveries:
            summary.totalDeliveries + earning.earningsArray.length,
        }),
        { earnings: 0, totalDeliveries: 0 },
      ),
    [storeEarningsData?.storeEarningsGraph?.earnings],
  );

  if (isStoreEarningsLoading) return <Spinner />;

  const items = [
    { label: t("Total Earnings"), value: formatPrice(totals.earnings) },
    { label: t("Total Deliveries"), value: String(totals.totalDeliveries) },
  ];

  return (
    <View style={{ paddingHorizontal: space[4], paddingBottom: space[3] }}>
      <DText variant="h3" style={{ marginBottom: space[3] }}>
        {t("Summary")}
      </DText>
      <Card style={{ flexDirection: "row" }}>
        {items.map((item, index) => (
          <View
            key={item.label}
            style={{
              flex: 1,
              gap: space[1],
              paddingStart: index === 0 ? 0 : space[3],
              paddingEnd: index === items.length - 1 ? 0 : space[3],
              borderStartWidth: index === 0 ? 0 : 1,
              borderStartColor: c.line,
            }}
          >
            <DText variant="caption" color="inkMuted" numberOfLines={2}>
              {item.label}
            </DText>
            <DText variant="price" adjustsFontSizeToFit numberOfLines={1}>
              {item.value}
            </DText>
          </View>
        ))}
      </Card>
    </View>
  );
}
