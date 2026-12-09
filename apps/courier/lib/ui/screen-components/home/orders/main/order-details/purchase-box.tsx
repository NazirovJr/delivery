import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { Button, DText, formatPrice, radius, type, useDastras } from "@/lib/ui/dastras";
import { validatePurchase } from "@/lib/utils/errand";

type PurchaseBoxProps = {
  saved?: number | null;
  max?: number | null;
  loading: boolean;
  onSave: (amount: number) => void | Promise<unknown>;
};

// Receipt amount of a shopping errand: entered by the courier, can be corrected until delivery.
export function PurchaseBox({ saved, max, loading, onSave }: PurchaseBoxProps) {
  const { c } = useDastras();
  const { t } = useTranslation();
  const [text, setText] = useState(saved ? String(saved) : "");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (saved) setText(String(saved));
  }, [saved]);

  const save = () => {
    const check = validatePurchase(text, max);
    if (!check.ok) {
      setError(
        check.error === "too_much"
          ? t("The amount is more than the limit of {{max}}", { max: formatPrice(max ?? 0) })
          : t("Enter an amount greater than zero"),
      );
      return;
    }
    setError(null);
    void onSave(check.amount);
  };

  return (
    <View className="gap-2 rounded-2xl p-3" style={{ backgroundColor: c.surfaceSunken }}>
      <DText variant="label" color="inkMuted">
        {t("Purchase amount from the receipt")}
      </DText>
      <BottomSheetTextInput
        value={text}
        onChangeText={(v) => {
          setText(v);
          setError(null);
        }}
        keyboardType="decimal-pad"
        maxLength={10}
        placeholder="0.00"
        placeholderTextColor={c.inkMuted}
        style={[
          type.body,
          {
            color: c.ink,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: error ? c.danger : c.line,
            backgroundColor: c.surface,
            padding: 12,
          },
        ]}
      />
      {!!error && (
        <DText variant="caption" color="danger">
          {error}
        </DText>
      )}
      <Button
        label={saved ? t("Update the amount") : t("Save the amount")}
        variant="secondary"
        block
        loading={loading}
        disabled={loading || !text.trim()}
        onPress={save}
      />
    </View>
  );
}
