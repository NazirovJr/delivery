import EarningsOrderDetailsMain from "@/lib/ui/screen-components/earning-order-details/view";
import { useDastras } from "@/lib/ui/dastras";
import { SafeAreaView } from "react-native";

export default function EarningsOrderDetailsScreen() {
  const { c } = useDastras();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.surface }}>
      <EarningsOrderDetailsMain />
    </SafeAreaView>
  );
}
