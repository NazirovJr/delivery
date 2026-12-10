// Core
import { InteractionManager, View } from "react-native";

// Interface
import { BottomSheetModal } from "@/lib/ui/dastras";
import { IWellDoneComponentProps } from "@/lib/utils/interfaces";

// Hooks
import { useCallback, useEffect } from "react";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

// Kit
import { Button, DText, Icon, radius, space, useDastras } from "@/lib/ui/dastras";
import { shouldAutoLeaveAfterDelivery } from "@/lib/utils/ratings";

const DELIVERED_REDIRECT_DELAY_MS = 4500;

export default function WelldoneComponent({
  orderId = "",
  status = "Delivered",
  setOrderId,
  canRate,
}: IWellDoneComponentProps) {
  const router = useRouter();
  const autoLeave = shouldAutoLeaveAfterDelivery(canRate);

  const leave = useCallback(() => {
    setOrderId("");
    InteractionManager.runAfterInteractions(() => {
      router.replace("/(tabs)/home/orders");
    });
  }, [router, setOrderId]);

  // Use Effect
  useEffect(() => {
    if (!orderId || !autoLeave) return;
    const timeoutId = setTimeout(leave, DELIVERED_REDIRECT_DELAY_MS);
    return () => clearTimeout(timeoutId);
  }, [orderId, autoLeave, leave]);

  // Hooks
  const { t } = useTranslation();
  const { c, shadow } = useDastras();
  return (
    <BottomSheetModal isVisible={!!orderId} placement="center" onClose={autoLeave ? undefined : () => setOrderId("")}>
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
        {!autoLeave && (
          <View style={{ alignSelf: "stretch", gap: space[2], marginTop: space[3] }}>
            <Button label={t("Rate")} variant="primary" block onPress={() => setOrderId("")} />
            <Button label={t("Back to orders")} variant="quiet" block onPress={leave} />
          </View>
        )}
      </View>
    </BottomSheetModal>
  );
}
