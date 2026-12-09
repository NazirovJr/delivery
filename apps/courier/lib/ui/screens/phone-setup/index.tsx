import { useDastras } from "@/lib/ui/dastras";
import { SafeAreaView } from "react-native-safe-area-context";
import PhoneSetupMain from "../../screen-components/home/phone-setup";

const PhoneSetupScreen = () => {
  const { c } = useDastras();
  return (
    <SafeAreaView
      edges={["bottom", "right", "left"]}
      className="w-full h-full"
      style={{ backgroundColor: c.surface }}
    >
      <PhoneSetupMain />
    </SafeAreaView>
  );
};

export default PhoneSetupScreen;
