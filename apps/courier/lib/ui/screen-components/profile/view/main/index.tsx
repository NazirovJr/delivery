import { useDastras } from "@/lib/ui/dastras";
import { IRiderProfileMainProps } from "@/lib/utils/interfaces/rider-profile.interface";
import { View } from "react-native";
import DocumentsSection from "../docs/documents";
import OtherDetailsSection from "../docs/other";

export default function ProfileMain({
  setIsFormOpened,
}: IRiderProfileMainProps) {
  // Hooks
  const { c } = useDastras();
  return (
    <View
      className="flex flex-col items-center w-full"
      style={{ backgroundColor: c.surface }}
    >
      <DocumentsSection setIsFormOpened={setIsFormOpened} />
      <OtherDetailsSection />
    </View>
  );
}
