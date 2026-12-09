import { useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from "react-native";

import { BottomSheetModal, Button, Chip, DText, SheetRibbon, radius, type, useDastras } from "@/lib/ui/dastras";
import {
  ABOUT_LABELS,
  CATEGORY_LABELS,
  COMPLAINT_CATEGORIES,
  COMPLAINT_MAX_LENGTH,
  COMPLAINT_MIN_LENGTH,
  isComplaintTextValid,
  type ComplaintAbout,
  type ComplaintCategory,
} from "@/lib/utils/ratings";

type ComplaintSheetProps = {
  visible: boolean;
  loading: boolean;
  targets: readonly ComplaintAbout[];
  onClose: () => void;
  onSubmit: (about: ComplaintAbout, category: ComplaintCategory, text: string) => void;
};

// Who, what happened, then free text. The "who" step is skipped when there is only one choice.
export function ComplaintSheet({ visible, loading, targets, onClose, onSubmit }: ComplaintSheetProps) {
  const { c } = useDastras();
  const { t } = useTranslation();
  const [about, setAbout] = useState<ComplaintAbout | null>(targets.length === 1 ? targets[0] : null);
  const [category, setCategory] = useState<ComplaintCategory | null>(null);
  const [text, setText] = useState("");
  const ready = !!about && !!category && isComplaintTextValid(text);

  return (
    <BottomSheetModal isVisible={visible} onClose={loading ? undefined : onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{
          width: "100%",
          maxHeight: "90%",
          backgroundColor: c.surfaceRaised,
          borderTopLeftRadius: radius.lg,
          borderTopRightRadius: radius.lg,
          overflow: "hidden",
        }}
      >
        <SheetRibbon />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 24, gap: 16 }}>
          <DText variant="h3">{t("Complain")}</DText>
          {targets.length > 1 && (
            <View style={{ gap: 8 }}>
              <DText variant="label" color="inkMuted">{t("Who is the complaint about?")}</DText>
              <View className="flex-row flex-wrap gap-2">
                {targets.map((a) => (
                  <Chip key={a} label={t(ABOUT_LABELS[a])} selected={about === a} onPress={() => setAbout(a)} />
                ))}
              </View>
            </View>
          )}
          <View style={{ gap: 8 }}>
            <DText variant="label" color="inkMuted">{t("What happened?")}</DText>
            <View className="flex-row flex-wrap gap-2">
              {COMPLAINT_CATEGORIES.map((k) => (
                <Chip key={k} label={t(CATEGORY_LABELS[k])} selected={category === k} onPress={() => setCategory(k)} />
              ))}
            </View>
          </View>
          <TextInput
            value={text}
            onChangeText={setText}
            maxLength={COMPLAINT_MAX_LENGTH}
            multiline
            placeholder={t("Describe the problem (at least {{n}} characters)", { n: COMPLAINT_MIN_LENGTH })}
            placeholderTextColor={c.inkMuted}
            style={[
              type.body,
              {
                color: c.ink,
                minHeight: 100,
                textAlignVertical: "top",
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: c.line,
                backgroundColor: c.surface,
                padding: 12,
              },
            ]}
          />
          <Button
            label={t("Send complaint")}
            variant="primary"
            size="lg"
            block
            loading={loading}
            disabled={loading || !ready}
            onPress={() => ready && onSubmit(about, category, text.trim())}
          />
          <Button label={t("Cancel")} variant="quiet" block disabled={loading} onPress={onClose} />
        </ScrollView>
      </KeyboardAvoidingView>
    </BottomSheetModal>
  );
}
