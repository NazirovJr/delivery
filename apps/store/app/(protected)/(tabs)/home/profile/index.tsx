import { useDastras } from "@/lib/ui/dastras";
import { ProfileScreen } from "@/lib/ui/screens";
import { SafeAreaView } from "react-native";

export default function Profile() {
  const { c } = useDastras();

  return (
    <SafeAreaView
      className="w-full h-full"
      style={{
        backgroundColor: c.surface,
      }}
    >
      <ProfileScreen />
    </SafeAreaView>
  );
}
