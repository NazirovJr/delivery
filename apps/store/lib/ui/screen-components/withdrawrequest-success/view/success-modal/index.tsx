import { View } from "react-native";
import { router } from "expo-router";
import { IWalletSuccessModalProps } from "@/lib/utils/interfaces/withdraw.interface";
import { Button, Card, DText, Icon, useDastras } from "@/lib/ui/dastras";
import { useTranslation } from "react-i18next";

const SuccessModal = ({ message }: IWalletSuccessModalProps) => {
  const { c } = useDastras();
  const { t } = useTranslation();
  return (
    <Card style={{ width: 350, maxWidth: "92%", alignItems: "center", gap: 12, padding: 24 }}>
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
        <Icon name="check" size={36} strokeWidth={2.2} color={c.blue} />
      </View>
      <DText variant="h2" align="center">
        {message}
      </DText>
      <DText color="inkMuted" align="center">
        {t("Usually it takes 1-2 business days")}
      </DText>
      <Button label={t("Okay")} variant="primary" size="lg" block onPress={() => router.back()} style={{ marginTop: 8 }} />
    </Card>
  );
};

export default SuccessModal;
