import { useDastras } from "@/lib/ui/dastras";
import { SafeAreaView } from "react-native";
import BankManagementMain from "../../screen-components/home/bank-management/view/main";
const BankManagementScreen = () => {
  // Hooks
  const { c } = useDastras();
  return (
    <SafeAreaView
      style={{ backgroundColor: c.surface }}
      className="h-full w-full"
    >
      <BankManagementMain />
    </SafeAreaView>
  );
};

export default BankManagementScreen;
