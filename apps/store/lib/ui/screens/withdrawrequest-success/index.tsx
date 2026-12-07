// Components
import { useDastras } from "@/lib/ui/dastras";
import { SafeAreaView } from "react-native-safe-area-context";
import WithdrawRquestSuccessMain from "../../screen-components/withdrawrequest-success/view/main";

export default function WithDrawRequestSuccessScreen() {
  const { c } = useDastras();
  return (
    <SafeAreaView
      style={{ backgroundColor: c.surface }}
      className="h-full w-full"
    >
      <WithdrawRquestSuccessMain />
    </SafeAreaView>
  );
}
