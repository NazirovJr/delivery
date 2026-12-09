import { logger } from "@dastras/core";
import * as Device from "expo-device";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Linking, Platform, ScrollView, View } from "react-native";

import { Button, Card, DText, radius, space, useDastras } from "@/lib/ui/dastras";
import { detectPhoneBrand, phoneSetupHints } from "@/lib/utils/phone-setup";

const openBatterySettings = async () => {
  try {
    await Linking.sendIntent("android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS");
  } catch (e) {
    logger.error("Battery settings intent failed", e);
    void Linking.openSettings();
  }
};

export default function PhoneSetupMain() {
  const { c } = useDastras();
  const { t } = useTranslation();
  const router = useRouter();
  const isAndroid = Platform.OS === "android";
  const hints = phoneSetupHints(detectPhoneBrand(Device.manufacturer, Device.brand));

  const steps: { title: string; text: string }[] = isAndroid
    ? [
        { title: t("Phone setup battery title"), text: t(hints.battery) },
        { title: t("Phone setup autostart title"), text: t(hints.autostart) },
        { title: t("Phone setup recents title"), text: t("Phone setup recents text") },
        { title: t("Phone setup location title"), text: t("Phone setup location text") },
      ]
    : [{ title: t("Phone setup location title"), text: t("Phone setup location text") }];

  return (
    <View className="flex-1 w-full" style={{ backgroundColor: c.surface }}>
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[5] }}
      >
        <DText color="inkMuted">{t("Phone setup intro")}</DText>
        {steps.map((s, i) => (
          <Card key={s.title} style={{ flexDirection: "row", gap: space[3] }}>
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: radius.pill,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: c.blueSoft,
              }}
            >
              <DText variant="bodyStrong" color="blue">
                {i + 1}
              </DText>
            </View>
            <View style={{ flex: 1, gap: space[1] }}>
              <DText variant="bodyStrong">{s.title}</DText>
              <DText color="inkMuted">{s.text}</DText>
            </View>
          </Card>
        ))}
      </ScrollView>

      <View className="w-full px-4 pb-4 gap-3">
        {isAndroid && (
          <Button
            label={t("Battery settings")}
            variant="secondary"
            size="lg"
            block
            icon="sliders"
            onPress={openBatterySettings}
          />
        )}
        <Button
          label={t("App settings")}
          variant="secondary"
          size="lg"
          block
          icon="pin"
          onPress={() => void Linking.openSettings()}
        />
        <Button
          label={t("Done")}
          variant="primary"
          size="lg"
          block
          icon="check"
          onPress={() => router.navigate("/(tabs)/home/orders")}
        />
      </View>
    </View>
  );
}
