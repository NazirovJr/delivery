import { useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, Platform, TextInput, View } from "react-native";

import {
  BottomSheetModal,
  Button,
  Chip,
  DText,
  SheetRibbon,
  radius,
  type,
  useDastras,
} from "@/lib/ui/dastras";
import {
  RELEASE_REASONS,
  buildReleaseReason,
  type ReleaseReason,
} from "@/lib/utils/order-actions";

type ReleaseSheetProps = {
  visible: boolean;
  loading: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
};

// Asks why the courier gives the order back; the reason is mandatory.
export function ReleaseSheet({ visible, loading, onClose, onConfirm }: ReleaseSheetProps) {
  const { c } = useDastras();
  const { t } = useTranslation();
  const [reason, setReason] = useState<ReleaseReason | null>(null);
  const [otherText, setOtherText] = useState("");
  const finalReason = buildReleaseReason(reason, otherText, t);

  return (
    <BottomSheetModal isVisible={visible} onClose={loading ? undefined : onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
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
          <DText variant="h3">{t("Why are you giving up the order?")}</DText>
          <View className="flex-row flex-wrap gap-2">
            {RELEASE_REASONS.map((r) => (
              <Chip key={r} label={t(r)} selected={reason === r} onPress={() => setReason(r)} />
            ))}
          </View>
          {reason === "Other" && (
            <TextInput
              value={otherText}
              onChangeText={setOtherText}
              maxLength={200}
              multiline
              placeholder={t("Describe the reason")}
              placeholderTextColor={c.inkMuted}
              style={[
                type.body,
                {
                  color: c.ink,
                  minHeight: 80,
                  textAlignVertical: "top",
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: c.line,
                  backgroundColor: c.surface,
                  padding: 12,
                },
              ]}
            />
          )}
          <Button
            label={t("Give up the order")}
            variant="danger"
            size="lg"
            block
            loading={loading}
            disabled={loading || !finalReason}
            onPress={() => finalReason && onConfirm(finalReason)}
          />
          <Button label={t("Cancel")} variant="quiet" block disabled={loading} onPress={onClose} />
        </View>
      </KeyboardAvoidingView>
    </BottomSheetModal>
  );
}
