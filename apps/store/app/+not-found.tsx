import { Stack, useRouter } from "expo-router";
import { View } from "react-native";
import { Button, DText, useDastras } from "@/lib/ui/dastras";
import { useTranslation } from "react-i18next";

export default function NotFoundScreen() {
  const { c } = useDastras();
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <>
      <Stack.Screen options={{ title: "Oops!" }} />
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          gap: 16,
          backgroundColor: c.surface,
        }}
      >
        <DText variant="h1" align="center">
          {t("This screen does not exist")}
        </DText>
        <Button label={t("Go to home screen")} variant="primary" size="lg" onPress={() => router.replace("/")} />
      </View>
    </>
  );
}
