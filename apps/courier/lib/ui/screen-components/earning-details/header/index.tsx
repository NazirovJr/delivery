// GraphQL
import { RIDER_EARNINGS_GRAPH } from "@/lib/apollo/queries/earnings.query";

// Hooks
import { useUserContext } from "@/lib/context/global/user.context";
import { QueryResult, useQuery } from "@apollo/client";

// Components
import { Card, DText, Spinner, formatPrice, space, useDastras } from "@/lib/ui/dastras";

// Interfacs
import { IRiderEarningsResponse } from "@/lib/utils/interfaces/rider-earnings.interface";

// Core
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

export default function EarningDetailsHeader() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();

  // States
  const [riderEarningsGrandTotal, setRiderEarningsGrandTotal] = useState({
    earnings: 0,
    tips: 0,
    totalDeliveries: 0,
  });

  // Contexts
  const { userId } = useUserContext();

  // Queries
  const { loading: isRiderEarningsLoading, data: riderEarningsData } = useQuery(
    RIDER_EARNINGS_GRAPH,
    {
      variables: {
        riderId: userId ?? "",
      },
    },
  ) as QueryResult<IRiderEarningsResponse | undefined, { riderId: string }>;

  useEffect(() => {
    if (riderEarningsData?.riderEarningsGraph?.earnings?.length) {
      const totalEarnings =
        riderEarningsData?.riderEarningsGraph?.earnings?.reduce(
          (acc, curr) => acc + curr.totalEarningsSum,
          0,
        );
      const totalTips = riderEarningsData?.riderEarningsGraph?.earnings?.reduce(
        (acc, curr) => acc + curr.totalTipsSum,
        0,
      );
      const totalDeliveries =
        riderEarningsData?.riderEarningsGraph.earnings.reduce(
          (acc, curr) => acc + curr.totalDeliveries,
          0,
        );
      setRiderEarningsGrandTotal({
        earnings: totalEarnings,
        tips: totalTips,
        totalDeliveries: totalDeliveries,
      });
    }
  }, []);

  if (isRiderEarningsLoading) return <Spinner />;

  const items = [
    { label: t("Total Earnings"), value: formatPrice(riderEarningsGrandTotal.earnings) },
    { label: t("Total Tips"), value: formatPrice(riderEarningsGrandTotal.tips) },
    { label: t("Total Deliveries"), value: String(riderEarningsGrandTotal.totalDeliveries) },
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
