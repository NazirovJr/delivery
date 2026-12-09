import { SafeAreaView } from "react-native-safe-area-context";

import { useDastras } from "@/lib/ui/dastras";
import CashMain from "../../screen-components/cash";

export default function CashScreen() {
  const { c } = useDastras();
  return (
    <SafeAreaView edges={["bottom", "right", "left"]} className="w-full h-full" style={{ backgroundColor: c.surface }}>
      <CashMain />
    </SafeAreaView>
  );
}
