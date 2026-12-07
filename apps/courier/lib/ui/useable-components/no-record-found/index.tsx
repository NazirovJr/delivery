import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { DText, Icon, useDastras } from "@/lib/ui/dastras";

export default function NoRecordFound() {
  const { t } = useTranslation();
  const { c } = useDastras();
  return (
    <View className="items-center my-24 gap-3">
      <Icon name="parcel" size={32} color={c.inkMuted} />
      <DText variant="bodyStrong" color="inkMuted" align="center">
        {t("No record found")}
      </DText>
    </View>
  );
}
