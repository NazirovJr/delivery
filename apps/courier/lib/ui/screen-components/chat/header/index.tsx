// Core
import { useContext } from "react";
import { View } from "react-native";

// Dastras kit
import { AppBar, IconButton, useDastras } from "@/lib/ui/dastras";

// Methods
import { callNumber } from "@/lib/utils/methods";

// Hooks
import { ConfigurationContext } from "@/lib/context/global/configuration.context";
import { useRoute } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

export default function ChatHeader() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const route = useRoute();
  const router = useRouter();
  const configuration = useContext(ConfigurationContext);
  const { orderId, phoneNumber, office } = route.params as {
    orderId: string;
    phoneNumber: string;
    office?: string;
  };
  const isOffice = office === "1";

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
        title={isOffice ? t("Office") : t("Contact Customer")}
        subtitle={isOffice ? undefined : `${t("Order number")} ${orderId ?? "-"}`}
        onBack={() => router.back()}
        backLabel={t("Back")}
        actions={
          <IconButton
            icon="phone"
            label={isOffice ? t("Call the office") : t("Contact Customer")}
            variant="blue"
            onPress={() =>
              callNumber((isOffice ? configuration?.officePhone : phoneNumber) ?? "")
            }
          />
        }
      />
    </View>
  );
}
