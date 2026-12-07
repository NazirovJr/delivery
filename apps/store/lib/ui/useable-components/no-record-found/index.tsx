import { DText, Icon, useDastras } from "@/lib/ui/dastras";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

export default function NoRecordFound({
  msg = "No record found",
}: {
  msg?: string;
}) {
  const { c } = useDastras();
  const { t } = useTranslation();
  return (
    <View style={{ alignItems: "center", gap: 12, marginVertical: 64 }}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: c.blueSoft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name="document" size={28} color={c.blue} />
      </View>
      <DText variant="bodyStrong" color="inkMuted" align="center">
        {t(msg)}
      </DText>
    </View>
  );
}
