// Core
import { SafeAreaView } from "react-native-safe-area-context";

// Components
import { useDastras } from "@/lib/ui/dastras";
import HelpMain from "../../screen-components/home/help/view/main";

const HelpScreen = () => {
  // Hooks
  const { c } = useDastras();
  return (
    <SafeAreaView
      edges={["bottom", "right", "left"]}
      className="w-full h-full"
      style={{ backgroundColor: c.surface }}
    >
      <HelpMain />
    </SafeAreaView>
  );
};

export default HelpScreen;
