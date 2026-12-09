import { space, useDastras } from "@/lib/ui/dastras";
import { IRiderProfileMainProps } from "@/lib/utils/interfaces/rider-profile.interface";
import { View } from "react-native";
import { MyRatingSection } from "@/lib/ui/ratings/MyRatingSection";
import DocumentsSection from "../docs/documents";
import OtherDetailsSection from "../docs/other";

export default function ProfileMain({
  setIsFormOpened,
}: IRiderProfileMainProps) {
  // Hooks
  const { c } = useDastras();
  return (
    <View
      style={{ width: "100%", alignItems: "center", paddingTop: space[4], backgroundColor: c.surface }}
    >
      <DocumentsSection setIsFormOpened={setIsFormOpened} />
      <OtherDetailsSection />
      <MyRatingSection />
    </View>
  );
}
