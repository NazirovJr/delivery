// Hooks
import { useDastras } from "@/lib/ui/dastras";

// Core
import { SafeAreaView } from "react-native";

// Components
import EarningsMain from "../../screen-components/earnings/view/main";

export default function EarningsScreen() {
  // Hooks
  const { c } = useDastras();
  return (
    <SafeAreaView style={{ backgroundColor: c.surface }}>
      <EarningsMain />
    </SafeAreaView>
  );
}
