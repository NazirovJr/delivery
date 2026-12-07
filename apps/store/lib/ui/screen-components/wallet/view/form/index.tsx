// Interfaces
import { IWithdrawModalProps } from "@/lib/utils/interfaces/withdraw.interface";

// Core
import { View } from "react-native";
import { ReactNativeModal } from "react-native-modal";

// Components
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
  const [ModalMarginTop, setModalMargintTop] = useState(400);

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
      style={{
        maxHeight: 400,
        width: "100%",
        height: "100%",
        backgroundColor: c.surfaceRaised,
        borderTopLeftRadius: radius.lg,
        borderTopRightRadius: radius.lg,
        padding: 5,
        alignItems: "center",
        shadowColor: "#000",
        shadowOffset: {
          width: 0,
          height: 2,
        },
        marginLeft: 0,
        marginTop: ModalMarginTop,
        shadowOpacity: 0.25,
        shadowRadius: 4,
      }}
    >
      <View style={{ flex: 1, width: "100%", padding: 16, gap: 16 }}>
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
            onFocus={() => setModalMargintTop(100)}
            onBlur={() => setModalMargintTop(40)}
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
    </ReactNativeModal>
  );
}
