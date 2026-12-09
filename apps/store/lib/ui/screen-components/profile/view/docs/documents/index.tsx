import { useUserContext } from "@/lib/context/global/user.context";
import useStoreRole from "@/lib/hooks/useStoreRole";
import { canUse } from "@/lib/utils/methods/role-access";
import { useTranslation } from "react-i18next";
import { Pressable, Share, View } from "react-native";

import { useApptheme } from "@/lib/context/theme.context";
import { Button, Card, DText, StatusPill, useDastras } from "@/lib/ui/dastras";
import CustomSwitch from "@/lib/ui/useable-components/switch-button";
import { app_theme } from "@/lib/utils/types/theme";
import { router } from "expo-router";

const Line = ({ label, value }: { label: string; value?: string | null }) => (
  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, minHeight: 44 }}>
    <DText>{label}</DText>
    <DText color="inkMuted" style={{ flexShrink: 1, textAlign: "right" }}>
      {value || "—"}
    </DText>
  </View>
);

export default function DocumentsSection() {
  const { currentTheme, toggleTheme } = useApptheme();
  const { c } = useDastras();
  const { t } = useTranslation();
  const { dataProfile } = useUserContext();
  const role = useStoreRole();
  const hasBusinessDetails = !!dataProfile?.hasBusinessDetails;
  const shareUrl = dataProfile?.shareUrl;

  const onShareMenu = () =>
    Share.share({
      message: t("Menu of {{name}}: {{url}}", { name: dataProfile?.name, url: shareUrl }),
    });

  return (
    <View style={{ width: "100%", paddingHorizontal: 16, gap: 16 }}>
      {canUse(role, "bankDetails") && (
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <DText variant="h3">{t("Bank Details")}</DText>
          <StatusPill
            label={hasBusinessDetails ? t("Submitted Data") : t("Missing Data")}
            tone={hasBusinessDetails ? "blue" : "danger"}
          />
        </View>
        <Button
          label={hasBusinessDetails ? t("Update") : t("Add")}
          variant="secondary"
          block
          onPress={() => router.push("/bank-management")}
        />
      </Card>
      )}

      {!!shareUrl && (
        <Card style={{ gap: 12 }}>
          <DText variant="h3">{t("Share menu")}</DText>
          <DText color="inkMuted">{t("Share menu description")}</DText>
          <Button label={t("Share menu")} variant="secondary" block onPress={onShareMenu} />
        </Card>
      )}

      <Card style={{ gap: 4 }}>
        <DText variant="h3">{t("Other Details")}</DText>
        <Line label={t("Address")} value={dataProfile?.address} />
        <View style={{ height: 1, backgroundColor: c.line }} />
        <Line label={t("Phone")} value={dataProfile?.phone} />
        <View style={{ height: 1, backgroundColor: c.line }} />
        <Line label={t("Delivery")} value={dataProfile?.ownDelivery ? t("Own couriers") : t("Dastras couriers")} />
        <View style={{ height: 1, backgroundColor: c.line }} />
        <Line label={t("Username")} value={dataProfile?.username} />
      </Card>

      <Card>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: currentTheme === "dark" }}
          onPress={() => toggleTheme(currentTheme as app_theme)}
          style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 44 }}
        >
          <DText variant="h3">{t("Theme")}</DText>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <DText color="inkMuted">{currentTheme === "dark" ? t("Dark") : t("Light")}</DText>
            <CustomSwitch value={currentTheme === "dark"} onToggle={() => toggleTheme(currentTheme as app_theme)} />
          </View>
        </Pressable>
      </Card>
    </View>
  );
}
