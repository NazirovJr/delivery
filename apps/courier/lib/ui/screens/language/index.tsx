import { useDastras } from "@/lib/ui/dastras";
import { SafeAreaView } from "react-native-safe-area-context";
import LanguageMain from "../../screen-components/home/language/view/main";

const LanguageScreen = () => {
  // Hooks
  const { c } = useDastras();
  return (
    <SafeAreaView
      style={{ backgroundColor: c.surface, height: "100%" }}
      className="h-full w-full"
    >
      <LanguageMain />
    </SafeAreaView>
  );
};

export default LanguageScreen;
