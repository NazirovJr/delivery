// Components
import { UPDATE_BUSINESS_DETAILS } from "@/lib/apollo/mutations/store.mutation";
import { STORE_PROFILE } from "@/lib/apollo/queries/store.query";
import { useUserContext } from "@/lib/context/global/user.context";
import { DText, useDastras } from "@/lib/ui/dastras";
import { CustomContinueButton, TextField } from "@/lib/ui/useable-components";

// Hooks
import { useMutation } from "@apollo/client";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Alert, FlatList, KeyboardAvoidingView } from "react-native";

// Core
import { Keyboard, TouchableWithoutFeedback, View } from "react-native";
import { showMessage } from "react-native-flash-message";

export default function BankManagementMain() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();

  // Contexts
  const { userId } = useUserContext();

  // states
  const [isError, setIsError] = useState({
    field: "",
    message: "",
  });
  const [formData, setFormData] = useState({
    bankName: "",
    accountName: "",
    accountNumber: "",
    accountCode: "",
  });
  // Mutations
  const [mutateBankDetails, { loading: areBankDetailsLoading }] = useMutation(
    UPDATE_BUSINESS_DETAILS,
    {
      onError: () => {
        showMessage({
          message: t("Failed to update bank details"),
          type: "danger",
        });
      },
      onCompleted: () => {
        setFormData({
          bankName: "",
          accountName: "",
          accountNumber: "",
          accountCode: "",
        });
        setIsError({
          field: "",
          message: "",
        });
      },
      refetchQueries: [
        { query: STORE_PROFILE, variables: { restaurantId: userId } },
      ],
    },
  );

  // Handlers
  const handleChange = (field: string, value: string) => {
    setFormData({ ...formData, [field]: value });
  };
  const handleSubmit = async () => {
    try {
      if (!formData.bankName) {
        setIsError({
          field: "bankName",
          message: t("Bank Name is required"),
        });
        return showMessage({
          message: t("Bank Name is required"),
          type: "danger",
        });
      } else if (!formData.accountName) {
        setIsError({
          field: "accountName",
          message: t("Account Name is required"),
        });
        return showMessage({
          message: t("Account Name is required"),
          type: "danger",
        });
      } else if (!formData.accountNumber) {
        setIsError({
          field: "accountNumber",
          message: t("Account Number is required"),
        });
        return showMessage({
          message: t("Account Number is required"),
          type: "danger",
        });
      } else if (!formData.accountCode) {
        setIsError({
          field: "accountCode",
          message: t("Account Code is required"),
        });
        return showMessage({
          message: t("Account Code is required"),
          type: "danger",
        });
      }
      await mutateBankDetails({
        variables: {
          updateRestaurantBussinessDetailsId: userId ?? "",
          bussinessDetails: {
            bankName: formData.bankName,
            accountName: formData.accountName,
            accountNumber: Number(formData.accountNumber),
            accountCode: formData.accountCode,
          },
        },
      });
      Alert.alert(
        t("Bank Details Updated"),
        t("Your bank details have been updated successfully"),
      );
    } catch {
      return;
    }
  };

  // UseEffect
  useEffect(() => {
    if (!areBankDetailsLoading) {
      setFormData({
        bankName: "",
        accountName: "",
        accountNumber: "",
        accountCode: "",
      });
    }
  }, [areBankDetailsLoading]);

  return (
    <View style={{ flex: 1, width: "100%", paddingHorizontal: 16, backgroundColor: c.surface }}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <KeyboardAvoidingView style={{ flex: 1 }}>
          <FlatList
            data={[
            <View style={{ gap: 8, marginBottom: 16 }}>
              <DText variant="bodyStrong">{t("Bank Name")}</DText>
              <TextField
                value={formData.bankName}
                placeholder={t("Swiss Bank")}
                style={isError.field === "bankName" ? { borderColor: c.danger, borderWidth: 2 } : undefined}
                onChangeText={(val) => {
                  setIsError({ field: "", message: "" });
                  handleChange("bankName", val);
                }}
              />
              {isError.field === "bankName" ? (
                <DText variant="caption" color="danger">
                  {isError.message}
                </DText>
              ) : null}
            </View>,
            <View style={{ gap: 8, marginBottom: 16 }}>
              <DText variant="bodyStrong">{t("Account Name")}</DText>
              <TextField
                value={formData.accountName}
                placeholder={t("Account_Name_Placeholder")}
                style={isError.field === "accountName" ? { borderColor: c.danger, borderWidth: 2 } : undefined}
                onChangeText={(val) => {
                  setIsError({ field: "", message: "" });
                  handleChange("accountName", val);
                }}
              />
              {isError.field === "accountName" ? (
                <DText variant="caption" color="danger">
                  {isError.message}
                </DText>
              ) : null}
            </View>,
            <View style={{ gap: 8, marginBottom: 16 }}>
              <DText variant="bodyStrong">{t("IBAN_SWIFT_BSB")}</DText>
              <TextField
                value={formData.accountCode}
                placeholder={t("IBAN_Placeholder")}
                style={isError.field === "accountCode" ? { borderColor: c.danger, borderWidth: 2 } : undefined}
                onChangeText={(val) => {
                  setIsError({ field: "", message: "" });
                  handleChange("accountCode", val);
                }}
              />
              {isError.field === "accountCode" ? (
                <DText variant="caption" color="danger">
                  {isError.message}
                </DText>
              ) : null}
            </View>,
            <View style={{ gap: 8, marginBottom: 16 }}>
              <DText variant="bodyStrong">{t("Account Number")}</DText>
              <TextField
                value={formData.accountNumber}
                placeholder={"7838246824682346"}
                keyboardType="number-pad"
                textContentType="password"
                style={isError.field === "accountNumber" ? { borderColor: c.danger, borderWidth: 2 } : undefined}
                onChangeText={(val) => {
                  setIsError({ field: "", message: "" });
                  handleChange("accountNumber", val);
                }}
              />
              {isError.field === "accountNumber" ? (
                <DText variant="caption" color="danger">
                  {isError.message}
                </DText>
              ) : null}
            </View>,
            <View>
              <CustomContinueButton
                title={areBankDetailsLoading ? t("Please wait") : t("Confirm")}
                disabled={areBankDetailsLoading}
                onPress={handleSubmit}
              />
            </View>,
          ]}
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingTop: 16, paddingBottom: bottom + 24 }}
            renderItem={({ item }) => item}
          />
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>
    </View>
  );
}
