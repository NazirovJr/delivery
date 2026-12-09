import { useTranslation } from "react-i18next";
import { Image, ScrollView, Share, View } from "react-native";

import {
  BottomSheetModal,
  Button,
  DText,
  Press,
  SheetRibbon,
  formatPrice,
  radius,
  space,
  useDastras,
} from "@/lib/ui/dastras";
import type { IConfiguration } from "@/lib/utils/interfaces";

type TransferSheetProps = {
  visible: boolean;
  loading: boolean;
  amount: number;
  configuration: IConfiguration;
  onClose: () => void;
  onConfirm: () => void;
};

// QR and wallet of the company for a customer who pays by transfer; the courier then confirms it.
export function TransferSheet({ visible, loading, amount, configuration, onClose, onConfirm }: TransferSheetProps) {
  const { c } = useDastras();
  const { t } = useTranslation();
  const { transferQr, transferAccount, transferRecipient, transferNote } = configuration;

  return (
    <BottomSheetModal isVisible={visible} onClose={loading ? undefined : onClose}>
      <View
        style={{
          width: "100%",
          maxHeight: "92%",
          backgroundColor: c.surfaceRaised,
          borderTopLeftRadius: radius.lg,
          borderTopRightRadius: radius.lg,
          overflow: "hidden",
        }}
      >
        <SheetRibbon />
        <ScrollView contentContainerStyle={{ padding: space[5], paddingTop: space[4], gap: space[3] }}>
          <DText variant="h3">{t("The customer pays by transfer")}</DText>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <DText color="inkMuted">{t("Amount to pay")}</DText>
            <DText variant="price">{formatPrice(amount)}</DText>
          </View>

          {!!transferQr && (
            <View style={{ alignItems: "center", gap: space[2] }}>
              <Image
                source={{ uri: transferQr }}
                resizeMode="contain"
                style={{ width: 260, height: 260, borderRadius: radius.md, backgroundColor: "#fff" }}
              />
              <DText variant="caption" color="inkMuted">
                {t("Let the customer scan the code")}
              </DText>
            </View>
          )}

          {!!transferAccount && (
            <Press
              accessibilityRole="button"
              accessibilityLabel={t("Wallet number")}
              onPress={() => void Share.share({ message: transferAccount })}
              style={{ padding: space[3], borderRadius: radius.md, backgroundColor: c.surfaceSunken }}
            >
              <DText variant="label" color="inkMuted">
                {t("Wallet number")}
              </DText>
              <DText variant="h3" selectable>
                {transferAccount}
              </DText>
              <DText variant="caption" color="inkMuted">
                {t("Tap the number to copy or share")}
              </DText>
            </Press>
          )}

          {!!transferRecipient && (
            <DText>
              {t("Recipient")}: <DText variant="bodyStrong">{transferRecipient}</DText>
            </DText>
          )}
          {!!transferNote && <DText color="inkMuted">{transferNote}</DText>}

          <Button
            label={t("The customer has transferred")}
            variant="primary"
            size="lg"
            block
            loading={loading}
            disabled={loading}
            onPress={onConfirm}
          />
          <Button label={t("Close")} variant="ghost" block disabled={loading} onPress={onClose} />
        </ScrollView>
      </View>
    </BottomSheetModal>
  );
}
