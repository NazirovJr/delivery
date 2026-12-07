// Interfaces
import { IWithdrawModalProps } from "@/lib/utils/interfaces/withdraw.interface";

// Core
import { KeyboardAvoidingView, Platform, View } from "react-native";

// Components
import BottomSheetModal from "@/lib/ui/useable-components/bottom-sheet-modal";
import { CustomContinueButton, TextField } from "@/lib/ui/useable-components";
import { DText, formatPrice, radius, useDastras } from "@/lib/ui/dastras";

// Hooks
import { useState } from "react";
import { useTranslation } from "react-i18next";

export default function WithdrawModal({
  isBottomModalOpen,
  setIsBottomModalOpen,
  currentTotal,
  handleFormSubmission,
  amountErrMsg,
  setAmountErrMsg,
  withdrawRequestLoading,
}: IWithdrawModalProps) {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();

  // States
  const [withdrawAmount, setWithdrawAmount] = useState("");

  // Handlers
  function handleTextChange(val: string) {
    setWithdrawAmount(val);
    setAmountErrMsg("");
  }
  return (
    <BottomSheetModal
      isVisible={isBottomModalOpen}
      onClose={() => setIsBottomModalOpen(false)}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{
          width: "100%",
          maxHeight: "70%",
          backgroundColor: c.surfaceRaised,
          borderTopLeftRadius: radius.lg,
          borderTopRightRadius: radius.lg,
        }}
      >
      <View style={{ width: "100%", padding: 16, gap: 16 }}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottomWidth: 1,
            borderBottomColor: c.line,
            paddingBottom: 12,
          }}
        >
          <DText variant="h3">{t("Available Amount")}</DText>
          <DText variant="price">{formatPrice(currentTotal ?? 0)}</DText>
        </View>
        <View style={{ gap: 8 }}>
          <DText variant="h3">{t("Enter Amount")}</DText>
          <TextField
            value={withdrawAmount}
            onChangeText={(val) => handleTextChange(val)}
            placeholder="0"
            keyboardType="number-pad"
            returnKeyType="done"
            style={amountErrMsg ? { borderColor: c.danger } : undefined}
          />
          {amountErrMsg ? (
            <DText variant="caption" color="danger">
              {amountErrMsg}
            </DText>
          ) : null}
        </View>
        <CustomContinueButton
          title={
            !withdrawRequestLoading ? t("Confirm Withdraw") : t("Please wait")
          }
          disabled={withdrawRequestLoading}
          onPress={() =>
            handleFormSubmission(Number(withdrawAmount)).then(() =>
              setWithdrawAmount(""),
            )
          }
        />
      </View>
      </KeyboardAvoidingView>
    </BottomSheetModal>
  );
}
