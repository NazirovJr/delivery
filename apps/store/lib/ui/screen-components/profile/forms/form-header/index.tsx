import { DText, space, useDastras } from "@/lib/ui/dastras";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

export default function FormHeader({ title }: { title: string }) {
  // Hooks
  const { t } = useTranslation();
  const { c } = useDastras();

  return (
    <View
      style={{
        alignSelf: "flex-start",
        alignItems: "flex-start",
        width: "100%",
        padding: space[3],
        borderBottomWidth: 1,
        borderBottomColor: c.line,
      }}
    >
      <DText variant="h3" color="inkMuted">
        {t(title)}
      </DText>
    </View>
  );
}
