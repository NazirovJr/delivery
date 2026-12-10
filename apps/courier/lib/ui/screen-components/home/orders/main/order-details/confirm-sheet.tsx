import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { BottomSheetModal, Button, DText, SheetRibbon, radius, useDastras } from "@/lib/ui/dastras";

type ConfirmSheetProps = {
  visible: boolean;
  loading?: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => void;
};

// Kit-style replacement for a two-button system Alert.
export function ConfirmSheet({ visible, loading, title, message, confirmLabel, onClose, onConfirm }: ConfirmSheetProps) {
  const { c } = useDastras();
  const { t } = useTranslation();

  return (
    <BottomSheetModal isVisible={visible} onClose={loading ? undefined : onClose}>
      <View
        style={{
          width: "100%",
          backgroundColor: c.surfaceRaised,
          borderTopLeftRadius: radius.lg,
          borderTopRightRadius: radius.lg,
          overflow: "hidden",
        }}
      >
        <SheetRibbon />
        <View className="flex flex-col gap-4 p-5 pt-6 w-full">
          <DText variant="h3">{title}</DText>
          <DText variant="body" color="inkMuted">
            {message}
          </DText>
          <Button label={confirmLabel} variant="primary" size="lg" block loading={loading} disabled={loading} onPress={onConfirm} />
          <Button label={t("Cancel")} variant="quiet" block disabled={loading} onPress={onClose} />
        </View>
      </View>
    </BottomSheetModal>
  );
}
