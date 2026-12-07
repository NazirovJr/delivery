import { useDastras } from "@/lib/ui/dastras";
import { View } from "react-native";
import VehicleTypeMainScreen from "../../screen-components/vehicle-type/main";

export default function VehicleTypeScreen() {
  // Hooks
  const { c } = useDastras();
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <VehicleTypeMainScreen />
    </View>
  );
}
