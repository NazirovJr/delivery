// Core
import { View } from "react-native";

// Components
import { useDastras } from "@/lib/ui/dastras";
import EarningsMain from "../../screen-components/earnings/view/main";

export default function EarningsScreen() {
  // Hooks
  const { c } = useDastras();
  // The native stack header already handles the top inset.
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <EarningsMain />
    </View>
  );
}
