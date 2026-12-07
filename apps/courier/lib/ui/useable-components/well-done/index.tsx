// Core
import { InteractionManager, View } from "react-native";

// Interface
import BottomSheetModal from "@/lib/ui/useable-components/bottom-sheet-modal";
import { IWellDoneComponentProps } from "@/lib/utils/interfaces";

// Hooks
import { useEffect } from "react";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

// Kit
import { DText, Icon, radius, space, useDastras } from "@/lib/ui/dastras";

const DELIVERED_REDIRECT_DELAY_MS = 4500;

export default function WelldoneComponent({
  orderId = "",
  status = "Delivered",
  setOrderId,
}: IWellDoneComponentProps) {
  const router = useRouter();

  // Use Effect
  useEffect(() => {
    if (!orderId) return;
    const timeoutId = setTimeout(() => {
      setOrderId("");
      InteractionManager.runAfterInteractions(() => {
        router.replace("/(tabs)/home/orders");
      });
    }, DELIVERED_REDIRECT_DELAY_MS);
    return () => clearTimeout(timeoutId);
  }, [orderId, router, setOrderId]);

  // Hooks
  const { t } = useTranslation();
  const { c, shadow } = useDastras();
  return (
    <BottomSheetModal isVisible={!!orderId} placement="center">
      <View
        style={[
          {
            backgroundColor: c.surfaceRaised,
            borderRadius: radius.lg,
            padding: space[6],
            gap: space[2],
            alignItems: "center",
          },
          shadow.float,
        ]}
      >
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: radius.pill,
            backgroundColor: c.saffron,
            alignItems: "center",
            justifyContent: "center",
            marginBottom: space[1],
          }}
        >
          <Icon name="check" size={28} color={c.onSaffron} />
        </View>
        <DText variant="h3" style={{ textAlign: "center" }}>
          {t("Well Done Rider")}
        </DText>
        <DText variant="body" color="inkMuted" style={{ textAlign: "center" }}>
          {t("Order Number")} #{orderId} {status ? t(status) : ""}
        </DText>
      </View>
    </BottomSheetModal>
  );
}
