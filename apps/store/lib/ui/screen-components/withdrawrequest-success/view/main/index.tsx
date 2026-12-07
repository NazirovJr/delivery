// Components
import SuccessModal from "../success-modal";

// Core
import { View } from "react-native";

// Hooks
import { useDastras } from "@/lib/ui/dastras";
import { useTranslation } from "react-i18next";

export default function WithdrawRquestSuccessMain() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        backgroundColor: c.surface,
      }}
    >
      <SuccessModal
        message={t("Your request for withdrawal has been submitted")}
      />
    </View>
  );
}
