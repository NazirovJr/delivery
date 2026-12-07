import { DText } from "@/lib/ui/dastras";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

export default function CustomScreenHeader({ title }: { title: string }) {
  const { t } = useTranslation();

  return (
    <View style={{ width: "100%", alignItems: "center", justifyContent: "center", padding: 4 }}>
      <DText variant="h3" accessibilityRole="header">
        {t(title)}
      </DText>
    </View>
  );
}
