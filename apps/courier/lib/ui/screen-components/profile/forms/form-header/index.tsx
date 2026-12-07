// Hooks
import { useTranslation } from "react-i18next";

// Core
import { View } from "react-native";
import { DText, space, useDastras } from "@/lib/ui/dastras";

export default function FormHeader({ title }: { title: string }) {
  // Hooks
  const { t } = useTranslation();
  const { c } = useDastras();
  return (
    <View
      style={{
        width: "100%",
        borderBottomWidth: 1,
        borderBottomColor: c.line,
        paddingBottom: space[3],
      }}
    >
      <DText variant="h2">{t(title)}</DText>
    </View>
  );
}
