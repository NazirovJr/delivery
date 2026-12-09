import { useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, Platform, TextInput, View } from "react-native";

import { BottomSheetModal, Button, DText, SheetRibbon, radius, type, useDastras } from "@/lib/ui/dastras";
import { RATE_TARGET_TITLES, RATING_COMMENT_MAX_LENGTH, buildRatingComment, type RateTarget } from "@/lib/utils/ratings";

import { StarRating } from "./StarRating";

type RateSheetProps = {
  target: RateTarget | null;
  loading: boolean;
  onClose: () => void;
  onSubmit: (target: RateTarget, stars: number, comment: string | null) => void;
};

// Closing is always possible: a grade is never forced.
export function RateSheet({ target, loading, onClose, onSubmit }: RateSheetProps) {
  const { c } = useDastras();
  const { t } = useTranslation();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");

  return (
    <BottomSheetModal isVisible={!!target} onClose={loading ? undefined : onClose}>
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
          <DText variant="h3">{target ? t(RATE_TARGET_TITLES[target]) : ""}</DText>
          <View style={{ alignItems: "center" }}>
            <StarRating value={stars} onChange={setStars} size={40} />
          </View>
          <TextInput
            value={comment}
            onChangeText={setComment}
            maxLength={RATING_COMMENT_MAX_LENGTH}
            multiline
            placeholder={t("Comment (optional)")}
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
          <Button
            label={t("Send rating")}
            variant="primary"
            size="lg"
            block
            loading={loading}
            disabled={loading || stars < 1}
            onPress={() => target && onSubmit(target, stars, buildRatingComment(comment))}
          />
          <Button label={t("Not now")} variant="quiet" block disabled={loading} onPress={onClose} />
        </View>
      </KeyboardAvoidingView>
    </BottomSheetModal>
  );
}
