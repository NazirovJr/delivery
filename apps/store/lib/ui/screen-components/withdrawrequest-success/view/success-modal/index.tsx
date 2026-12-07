// Expo
import { router } from "expo-router";

// Interfaces
import { IWalletSuccessModalProps } from "@/lib/utils/interfaces/withdraw.interface";

// Core
import { View } from "react-native";
import { Button, Card, DText, Icon, useDastras } from "@/lib/ui/dastras";

// Hooks
import { useTranslation } from "react-i18next";

const SuccessModal = ({ message }: IWalletSuccessModalProps) => {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  return (
    <Card style={{ width: "100%", maxWidth: 380, alignItems: "center", gap: 12, padding: 24 }}>
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.blueSoft,
        }}
      >
        <Icon name="check" size={36} strokeWidth={2.4} color={c.blue} />
      </View>
      <DText variant="h2" align="center">
        {message}
      </DText>
      <DText color="inkMuted" align="center">
        {t("Usually it takes 1-2 business days")}
      </DText>
      <Button
        label={t("Done")}
        variant="primary"
        size="lg"
        block
        style={{ marginTop: 12 }}
        onPress={() => router.back()}
      />
    </Card>
  );
};

export default SuccessModal;
