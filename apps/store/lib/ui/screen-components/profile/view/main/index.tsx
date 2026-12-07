import { useDastras } from "@/lib/ui/dastras";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { ScrollView, View } from "react-native";
import DocumentsSection from "../docs/documents";

export default function ProfileMain() {
  // Hooks
  const { c } = useDastras();
  const tabBarHeight = useBottomTabBarHeight();
  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: tabBarHeight + 24 }}
      showsVerticalScrollIndicator={false}
      style={{ flex: 1, backgroundColor: c.surface }}
    >
      <View style={{ alignItems: "center" }}>
        <DocumentsSection />
      </View>
    </ScrollView>
  );
}
