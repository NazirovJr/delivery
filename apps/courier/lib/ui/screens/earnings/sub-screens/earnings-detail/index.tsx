import EarningDetailsMain from "@/lib/ui/screen-components/earning-details/view";
import { IDateFilter } from "@/lib/utils/interfaces/rider-earnings.interface";
import { useState } from "react";
import { SafeAreaView } from "react-native";
import { useDastras } from "@/lib/ui/dastras";

export default function EarningsDetailScreen() {
  const { c } = useDastras();
  const [dateFilter, setDateFilter] = useState<IDateFilter>({
    startDate: "",
    endDate: "",
  });
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.surface }}>
      <EarningDetailsMain
        dateFilter={dateFilter}
        setDateFilter={setDateFilter}
      />
    </SafeAreaView>
  );
}
