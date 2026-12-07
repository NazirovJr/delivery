// Hooks
import { useApptheme } from "@/lib/context/global/theme.context";
import { useUserContext } from "@/lib/context/global/user.context";
import { app_theme } from "@/lib/utils/types/theme";
import { useTranslation } from "react-i18next";

// Core
import { View } from "react-native";
import { Card, DText, SectionHead } from "@/lib/ui/dastras";
import CustomSwitch from "@/lib/ui/useable-components/switch-button";

export default function OtherDetailsSection() {
  // Hooks
  const { t } = useTranslation();
  const { dataProfile } = useUserContext();
  const { currentTheme, toggleTheme } = useApptheme();

  return (
    <View className="flex flex-col items-start w-full px-4 pb-8 mt-4 gap-3">
      <SectionHead title={t("Other information")} />
      <Card style={{ width: "100%", gap: 4 }}>
        <DText variant="caption" color="inkMuted">
          {t("Email")}
        </DText>
        <DText variant="bodyStrong">
          {dataProfile?.email ?? "example@email.com"}
        </DText>
      </Card>
      <Card style={{ width: "100%", gap: 4 }}>
        <DText variant="caption" color="inkMuted">
          {t("Phone")}
        </DText>
        <DText variant="bodyStrong">{dataProfile?.phone ?? "—"}</DText>
      </Card>
      <Card style={{ width: "100%" }}>
        <View className="flex flex-row items-center justify-between w-full">
          <DText variant="h3">{t("Theme")}</DText>
          <CustomSwitch
            value={currentTheme === "dark"}
            onToggle={() => toggleTheme(currentTheme as app_theme)}
          />
        </View>
      </Card>
    </View>
  );
}
