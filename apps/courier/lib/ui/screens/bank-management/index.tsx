import { useDastras } from "@/lib/ui/dastras";
import { SafeAreaView } from "react-native";
import BankManagementMain from "../../screen-components/home/bank-management/view/main";
const BankManagementScreen = () => {
  // Hooks
  const { c } = useDastras();
  return (
    <SafeAreaView
      style={{ backgroundColor: c.surface, height: "100%" }}
    >
      <BankManagementMain />
    </SafeAreaView>
  );
};

export default BankManagementScreen;
