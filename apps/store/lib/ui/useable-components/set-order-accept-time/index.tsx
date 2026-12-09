/* eslint-disable @typescript-eslint/no-unused-vars */
import { useState } from "react";

import { Platform, View } from "react-native";

// Hooks
import useAcceptOrder from "@/lib/hooks/useAcceptOrder";
import useOrderRing from "@/lib/hooks/useOrderRing";

// Constants
import { TIMES } from "@/lib/utils/constants";

// Interface
import { ISetOrderTimeComponentProps } from "@/lib/utils/interfaces";

// UI

// Icons
import { Button, Chip, DText, IconButton } from "@/lib/ui/dastras";
import { useSoundContext } from "@/lib/context/global/sound.context";
import { useTranslation } from "react-i18next";
import CustomContinueButton from "../custom-continue-button";
import usePrintOrder from "@/lib/hooks/usePrintOrder";
import FlashMessageComponent from "../flash-message";

const SetTimeScreenAndAcceptOrder = ({
  id,
  orderId,
  scheduled,
  handleDismissModal,
  onOrderAccepted,
}: ISetOrderTimeComponentProps) => {
  // Hooks
  const { silenceRing } = useSoundContext();
  const { t } = useTranslation();

  // States
  const [selectedTime, setSelectedTime] = useState(TIMES[0]);
  const [isAcceptingOrder, setIsAcceptingOrder] = useState(false);

  const { muteRing, loading: loadingRing } = useOrderRing();
  const { acceptOrder, loading: loadingAcceptOrder } = useAcceptOrder();
  const { printOrder } = usePrintOrder();
  const isSubmitting = loadingAcceptOrder || loadingRing || isAcceptingOrder;

  const onAcceptOrderHandler = async () => {
    if (isSubmitting) return;

    try {
      setIsAcceptingOrder(true);
      await silenceRing();
      await acceptOrder(id, selectedTime?.toString() || "0");
      muteRing(orderId).catch(() => {});
      FlashMessageComponent({
        message: t("Order accepted. Opening Processing."),
      });
      onOrderAccepted();
    } catch {
      // FlashMessageComponent({ message: err?.message ?? "Order accept failed" });
    } finally {
      setIsAcceptingOrder(false);
    }
  };
  const onAcceptAndPrintOrderHandler = async () => {
    if (isSubmitting) return;

    try {
      setIsAcceptingOrder(true);
      const status = await printOrder(id);

      if (status) {
        // null means it's ioS so ignore printing and true mean print wa successfull
        await silenceRing();
        await acceptOrder(id, selectedTime?.toString() || "0");
        muteRing(orderId).catch(() => {});
        FlashMessageComponent({
          message: t("Order accepted. Opening Processing."),
        });
        onOrderAccepted();
      }

      setIsAcceptingOrder(false);
    } catch {
      // FlashMessageComponent({ message: err?.message ?? "Order accept failed" });
    } finally {
      setIsAcceptingOrder(false);
    }
  };

  return (
    <View style={{ flex: 1, alignSelf: "stretch", paddingHorizontal: 16, paddingBottom: 80 }}>
      <View style={{ flexDirection: "row", alignItems: "center", marginVertical: 16 }}>
        <DText variant="h3" align="center" style={{ flex: 1 }}>
          {scheduled ? t("Accept scheduled order") : t("Set Preparation Time")}
        </DText>
        <IconButton icon="close" label={t("Cancel")} variant="ghost" onPress={handleDismissModal} />
      </View>

      {scheduled ? (
        <DText color="inkMuted" style={{ marginBottom: 24 }}>
          {t("Start cooking when the 'Time to cook' notification arrives")}
        </DText>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 24 }}>
          {TIMES.map((time) => (
            <Chip
              key={time}
              label={`${time} ${t("mins")}`}
              selected={selectedTime === time}
              onPress={() => setSelectedTime(time)}
            />
          ))}
        </View>
      )}

      <CustomContinueButton
        disabled={isSubmitting}
        isLoading={isSubmitting}
        onPress={onAcceptOrderHandler}
        title={scheduled ? t("Accept") : t("Done")}
      />
      {Platform.OS === "android" && (
        <Button
          label={t("AcceptAndPrint")}
          variant="quiet"
          size="lg"
          block
          disabled={isSubmitting}
          loading={isSubmitting}
          onPress={onAcceptAndPrintOrderHandler}
          style={{ marginTop: 12 }}
        />
      )}
    </View>
  );
};

export default SetTimeScreenAndAcceptOrder;
