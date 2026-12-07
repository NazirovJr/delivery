// Core
import { View } from "react-native";

// Dastras kit
import { AppBar, IconButton, useDastras } from "@/lib/ui/dastras";

// Methods
import { callNumber } from "@/lib/utils/methods";

// Hooks
import { useRoute } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

export default function ChatHeader() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const route = useRoute();
  const router = useRouter();
  const { orderId, phoneNumber } = route.params as {
    orderId: string;
    phoneNumber: string;
  };

  return (
    <View
      style={{
        backgroundColor: c.surfaceRaised,
        borderBottomWidth: 1,
        borderBottomColor: c.line,
        paddingTop: 8,
      }}
    >
      <AppBar
        title={t("Contact Customer")}
        subtitle={`${t("Order number")} ${orderId ?? "-"}`}
        onBack={() => router.back()}
        backLabel={t("Back")}
        actions={
          <IconButton
            icon="phone"
            label={t("Contact Customer")}
            variant="blue"
            onPress={() => callNumber(phoneNumber ?? "")}
          />
        }
      />
    </View>
  );
}
