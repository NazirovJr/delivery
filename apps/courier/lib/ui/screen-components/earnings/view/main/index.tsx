// Core
import { FlatList, useWindowDimensions, View } from "react-native";
import { useCallback, useMemo } from "react";

// Interfaces
import {
  IRiderEarnings,
  IRiderEarningsResponse,
} from "@/lib/utils/interfaces/rider-earnings.interface";

// Charts
import { barDataItem } from "react-native-gifted-charts";

// GraphQL
import { RIDER_EARNINGS_GRAPH } from "@/lib/apollo/queries/earnings.query";

// Hooks
import { useUserContext } from "@/lib/context/global/user.context";
import { QueryResult, useQuery } from "@apollo/client";
import { useTranslation } from "react-i18next";

// Expo
import { router } from "expo-router";

// Skeletons
import { EarningScreenMainLoading } from "@/lib/ui/skeletons";

// Components
import EarningsBarChart from "../../bar-chart";
import EarningStack from "../earnings-stack";

import { formatDayKey, parseDayKey } from "@/lib/utils/methods/date-time";

// Kit
import {
  Card,
  DText,
  SectionHead,
  formatPrice,
  useDastras,
} from "@/lib/ui/dastras";

export default function EarningsMain() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();

  // Contexts
  const { userId, setModalVisible } = useUserContext();

  // Queries
  const { loading: isRiderEarningsLoading, data: riderEarningsData } = useQuery(
    RIDER_EARNINGS_GRAPH,
    {
      variables: {
        riderId: userId ?? "",
      },
    },
  ) as QueryResult<IRiderEarningsResponse | undefined, { riderId: string }>;

  const barData: barDataItem[] = useMemo(() => {
    const earnings = (riderEarningsData?.riderEarningsGraph.earnings ?? [])
      .slice(0, 5)
      .sort(
        (a, b) =>
          (parseDayKey(String(a.date))?.getTime() ?? 0) -
          (parseDayKey(String(b.date))?.getTime() ?? 0),
      );
    return earnings.map((earning: IRiderEarnings, i) => ({
      value: Math.abs(earning.totalEarningsSum),
      label: formatDayKey(String(earning._id), false),
      frontColor: i === earnings.length - 1 ? c.saffron : c.blue,
      topLabelComponent: () => (
        <DText
          variant="label"
          numberOfLines={1}
          style={{ fontSize: 10, marginBottom: 4, textAlign: "center", width: 72 }}
        >
          {formatPrice(Math.abs(earning.totalEarningsSum), "").trim()}
        </DText>
      ),
    }));
  }, [riderEarningsData, c.blue, c.saffron]);

  const renderEarning = useCallback(
    ({ item }: { item: IRiderEarnings }) => (
      <EarningStack
        date={item?.date}
        earning={item?.totalEarningsSum}
        totalDeliveries={item?.earningsArray.length}
        _id={item?._id}
        tip={item?.totalTipsSum}
        earningsArray={item?.earningsArray}
        setModalVisible={setModalVisible}
      />
    ),
    [setModalVisible],
  );

  // If loading
  if (isRiderEarningsLoading) return <EarningScreenMainLoading />;

  const earnings = riderEarningsData?.riderEarningsGraph?.earnings?.slice(0, 5);

  return (
    <FlatList
      data={earnings}
      style={{ backgroundColor: c.surface }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
      showsVerticalScrollIndicator={false}
      keyExtractor={(item: IRiderEarnings, index) =>
        item?._id ?? String(item?.date ?? index)
      }
      ListHeaderComponent={
        <>
          <Card style={{ marginTop: 8, marginBottom: 24, overflow: "hidden" }}>
            <EarningsBarChart
              data={barData}
              width={Math.max(windowWidth - 104, 220)}
              height={180}
              frontColor={c.blue}
              barWidth={barData.length > 4 ? 36 : 40}
              spacing={24}
              rulesColor={c.line}
              xAxisLabelTextStyle={{ fontSize: 9, color: c.inkMuted }}
              yAxisTextStyle={{ fontSize: 9, color: c.inkMuted }}
            />
          </Card>
          <SectionHead
            title={t("Recent Activity")}
            action={t("See More")}
            style={{ marginBottom: 12 }}
            onAction={() => {
              setModalVisible({
                bool: false,
                _id: "",
                date: "",
                earningsArray: [],
                totalEarningsSum: 0,
                totalTipsSum: 0,
                totalDeliveries: 0,
              });
              router.push("/(tabs)/earnings/(routes)/earnings-detail");
            }}
          />
        </>
      }
      ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
      ListEmptyComponent={
        <DText
          variant="bodyStrong"
          color="inkMuted"
          align="center"
          style={{ marginVertical: 48 }}
        >
          {t("No record found")}
        </DText>
      }
      renderItem={renderEarning}
    />
  );
}
