// Components
import { useDastras } from "@/lib/ui/dastras";
import EarningDetailsMain from "@/lib/ui/screen-components/earning-details/view";

// Interfaces
import { IDateFilter } from "@/lib/utils/interfaces/rider-earnings.interface";

// Hooks
import { useState } from "react";

// Core
import { View } from "react-native";

export default function EarningsDetailScreen() {
  // Hooks
  const { c } = useDastras();

  // States
  const [dateFilter, setDateFilter] = useState<IDateFilter>({
    startDate: "",
    endDate: "",
  });
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <EarningDetailsMain
        dateFilter={dateFilter}
        setDateFilter={setDateFilter}
      />
    </View>
  );
}
