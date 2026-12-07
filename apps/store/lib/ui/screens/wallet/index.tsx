// Core
import { View } from "react-native";

// Components
import { useDastras } from "@/lib/ui/dastras";
import WalletMain from "../../screen-components/wallet/view/main";

export default function WalletScreen() {
  // Hooks
  const { c } = useDastras();

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <WalletMain />
    </View>
  );
}
