// Core
import { View } from "react-native";

// Interfaces
import { IRiderEarningsDetailProps } from "@/lib/utils/interfaces/earning.interface";

// Components
import { DText, space } from "@/lib/ui/dastras";
import NoRecordFound from "@/lib/ui/useable-components/no-record-found";
import { useTranslation } from "react-i18next";
import { FlatList } from "react-native-gesture-handler";
import EarningStack from "../../../earnings/view/earnings-stack";

export default function EarningsDetailStacks({
  riderEarningsData,
  isRiderEarningsLoading,
  setModalVisible,
}: IRiderEarningsDetailProps) {
  // Hooks
  const { t } = useTranslation();

  // If Loading
  if (isRiderEarningsLoading) return <NoRecordFound />;

  return (
    <FlatList
      data={riderEarningsData?.riderEarningsGraph?.earnings}
      contentContainerStyle={{ paddingHorizontal: space[4], paddingBottom: 48 }}
      ItemSeparatorComponent={() => <View style={{ height: space[2] }} />}
      keyExtractor={(item, index) => item?._id ?? String(item?.date ?? index)}
      style={{ height: "55%" }}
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
      renderItem={(info) => {
        return (
          <EarningStack
            date={info?.item?.date}
            earning={info?.item?.totalEarningsSum}
            totalDeliveries={info?.item?.earningsArray.length}
            _id={info?.item?._id}
            tip={info?.item?.totalTipsSum}
            earningsArray={info?.item?.earningsArray}
            key={info?.item?._id ?? info.index}
            setModalVisible={setModalVisible}
          />
        );
      }}
    />
  );
}
