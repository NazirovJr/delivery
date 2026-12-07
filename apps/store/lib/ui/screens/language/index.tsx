// Core
import { SafeAreaView } from "react-native";

// Componnets
import { useDastras } from "@/lib/ui/dastras";
import LanguageMain from "../../screen-components/home/language/view/main";

const LanguageScreen = () => {
  // Hooks
  const { c } = useDastras();
  return (
    <SafeAreaView
      style={{ backgroundColor: c.surface }}
      className="h-full w-full"
    >
      <LanguageMain />
    </SafeAreaView>
  );
};

export default LanguageScreen;
