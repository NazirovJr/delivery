import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { BottomSheetModal, Button, Chip, DText, useDastras } from "@/lib/ui/dastras";

const REASON_KEYS = [
  "Decline reason: no products",
  "Decline reason: too many orders",
  "Decline reason: closing",
  "Decline reason: other",
] as const;

interface Props {
  isVisible: boolean;
  loading?: boolean;
  onClose: () => void;
  // Reason text in the current app language: the customer sees it.
  onConfirm: (reason: string) => void;
}

export default function DeclineOrderDialog({ isVisible, loading, onClose, onConfirm }: Props) {
  const { c } = useDastras();
  const { t } = useTranslation();
  const [reasonKey, setReasonKey] = useState<(typeof REASON_KEYS)[number]>(REASON_KEYS[0]);

  return (
    <BottomSheetModal isVisible={isVisible} onClose={loading ? undefined : onClose} placement="center">
      <View style={{ backgroundColor: c.surfaceRaised, borderRadius: 24, padding: 20 }}>
        <DText variant="h3">{t("Decline this order?")}</DText>
        <DText variant="caption" color="inkMuted" style={{ marginTop: 4, marginBottom: 16 }}>
          {t("Choose a reason. The customer will see it.")}
        </DText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 20 }}>
          {REASON_KEYS.map((key) => (
            <Chip key={key} label={t(key)} selected={reasonKey === key} onPress={() => setReasonKey(key)} />
          ))}
        </View>
        <Button
          label={t("Decline order")}
          variant="danger"
          size="lg"
          block
          loading={loading}
          onPress={() => onConfirm(t(reasonKey))}
        />
        <Button
          label={t("Back")}
          variant="quiet"
          size="lg"
          block
          disabled={loading}
          onPress={onClose}
          style={{ marginTop: 8 }}
        />
      </View>
    </BottomSheetModal>
  );
}
