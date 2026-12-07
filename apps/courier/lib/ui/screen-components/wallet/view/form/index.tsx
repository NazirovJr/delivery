// Interfaces
import { IWithdrawModalProps } from "@/lib/utils/interfaces/withdraw.interface";

// Core
import { KeyboardAvoidingView, Platform, TextInput, View } from "react-native";
import { ReactNativeModal } from "react-native-modal";

// Components
import {
  Button,
  DText,
  SheetRibbon,
  formatPrice,
  radius,
  type,
  useDastras,
} from "@/lib/ui/dastras";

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
    <ReactNativeModal
      isVisible={isBottomModalOpen}
      animationIn="slideInUp"
      animationOut="slideOutDown"
      onBackdropPress={() => {
        setIsBottomModalOpen(false);
      }}
      useNativeDriver={true}
      style={{ margin: 0, justifyContent: "flex-end" }}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{
          width: "100%",
          maxHeight: "70%",
          backgroundColor: c.surfaceRaised,
          borderTopLeftRadius: radius.lg,
          borderTopRightRadius: radius.lg,
          overflow: "hidden",
        }}
      >
        <SheetRibbon />
        <View className="flex flex-col gap-4 p-5 pt-6 w-full">
          <View className="flex flex-row justify-between items-center w-full">
            <DText variant="caption" color="inkMuted">
              {t("Available Amount")}
            </DText>
            <DText variant="price">{formatPrice(Number(currentTotal) || 0)}</DText>
          </View>
          <View className="flex flex-col gap-2 w-full">
            <DText variant="h3">{t("Enter Amount")}</DText>
            <TextInput
              value={withdrawAmount}
              onChangeText={(val) => handleTextChange(val)}
              maxLength={9999999}
              placeholder="0"
              placeholderTextColor={c.inkMuted}
              keyboardType="number-pad"
              returnKeyType="done"
              style={[
                type.body,
                {
                  color: c.ink,
                  height: 52,
                  borderRadius: radius.md,
                  borderWidth: amountErrMsg ? 2 : 1,
                  borderColor: amountErrMsg ? c.danger : c.line,
                  backgroundColor: c.surface,
                  paddingHorizontal: 16,
                },
              ]}
            />
            {!!amountErrMsg && (
              <DText variant="caption" color="danger">
                {amountErrMsg}
              </DText>
            )}
          </View>
          <Button
            label={
              !withdrawRequestLoading ? t("Confirm Withdraw") : t("Please wait")
            }
            variant="primary"
            size="lg"
            block
            disabled={withdrawRequestLoading}
            onPress={() =>
              handleFormSubmission(Number(withdrawAmount)).then(() =>
                setWithdrawAmount(""),
              )
            }
          />
        </View>
      </KeyboardAvoidingView>
    </ReactNativeModal>
  );
}
