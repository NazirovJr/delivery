// Components
import { UPDATE_BUSINESS_DETAILS } from "@/lib/apollo/mutations/rider.mutation";
import { RIDER_PROFILE } from "@/lib/apollo/queries";
import { useUserContext } from "@/lib/context/global/user.context";
import { DText, radius, type, useDastras } from "@/lib/ui/dastras";
import { CustomContinueButton } from "@/lib/ui/useable-components";

// Hooks
import { useMutation } from "@apollo/client";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

// Core
import {
  Keyboard,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { showMessage } from "react-native-flash-message";
import { logger } from "@dastras/core";

export default function BankManagementMain() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const { userId, dataProfile } = useUserContext();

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
      onError: (error) => {
        showMessage({
          message: t("Failed to update bank details"),
          type: "danger",
        });
        logger.error("Failed to update bank details", error);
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
      refetchQueries: [{ query: RIDER_PROFILE, variables: { id: userId } }],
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
          updateRiderBussinessDetailsId: userId,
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
    } catch (error) {
      logger.error("Bank details request failed", error);
    }
  };

  // UseEffect
  useEffect(() => {
    if (
      !areBankDetailsLoading &&
      dataProfile?.bussinessDetails &&
      Object.values(dataProfile?.bussinessDetails).length > 0
    ) {
      setFormData({
        bankName: dataProfile?.bussinessDetails.bankName ?? "",
        accountName: dataProfile?.bussinessDetails.accountName ?? "",
        accountNumber: String(
          dataProfile?.bussinessDetails.accountNumber ?? "",
        ),
        accountCode: dataProfile?.bussinessDetails.accountCode ?? "",
      });
    }
  }, [dataProfile?.bussinessDetails, areBankDetailsLoading]);
  const fields = [
    {
      key: "bankName",
      label: t("Bank Name"),
      placeholder: t("Swiss Bank"),
    },
    {
      key: "accountName",
      label: t("Account holder name"),
      placeholder: "Micheal Kim",
    },
    {
      key: "accountCode",
      label: "IBAN / Swift / BSB",
      placeholder: "PK33",
    },
    {
      key: "accountNumber",
      label: t("Account Number"),
      placeholder: "7838246824682346",
    },
  ] as const;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.surface }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      onScrollBeginDrag={Keyboard.dismiss}
    >
      {fields.map((field) => {
        const hasError = isError.field === field.key;
        return (
          <View key={field.key} style={{ gap: 8, marginBottom: 16 }}>
            <DText variant="bodyStrong">{field.label}</DText>
            <TextInput
              value={formData[field.key]}
              placeholder={field.placeholder}
              placeholderTextColor={c.inkMuted}
              style={[
                type.body,
                {
                  height: 52,
                  paddingHorizontal: 16,
                  borderRadius: radius.md,
                  borderWidth: hasError ? 2 : 1,
                  borderColor: hasError ? c.danger : c.line,
                  backgroundColor: c.surfaceRaised,
                  color: c.ink,
                },
              ]}
              onChangeText={(val) => {
                setIsError({ field: "", message: "" });
                handleChange(field.key, val);
              }}
            />
            {hasError ? (
              <DText variant="caption" color="danger">
                {isError.message}
              </DText>
            ) : null}
          </View>
        );
      })}
      <CustomContinueButton
        title={areBankDetailsLoading ? t("Please wait") : t("Confirm")}
        disabled={areBankDetailsLoading}
        onPress={handleSubmit}
      />
    </ScrollView>
  );
}
