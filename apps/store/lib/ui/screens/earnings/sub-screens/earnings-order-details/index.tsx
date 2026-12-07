// Components
import { useDastras } from "@/lib/ui/dastras";
import EarningsOrderDetailsMain from "@/lib/ui/screen-components/earning-order-details/view";

// Core
import { View } from "react-native";

export default function EarningsOrderDetailsScreen() {
  // Hooks
  const { c } = useDastras();
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <EarningsOrderDetailsMain />
    </View>
  );
}
