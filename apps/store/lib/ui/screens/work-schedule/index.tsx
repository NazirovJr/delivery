// Core
import { SafeAreaView } from "react-native";

// Components
import { useDastras } from "@/lib/ui/dastras";
import WorkScheduleMain from "../../screen-components/work-schedule/view/main";

export default function WorkScheduleScreen() {
  // Hooks
  const { c } = useDastras();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.surface }}>
      <WorkScheduleMain />
    </SafeAreaView>
  );
}
