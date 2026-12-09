import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { TextField } from "@/lib/ui/common";
import { DText, formatPrice, OptionRow, space } from "@/lib/ui/dastras";
import { Field } from "@/lib/ui/form";
import { PinMap } from "@/lib/ui/PinMap";
import { DETAILS_MAX, type ErrandKind, type Payer } from "@/lib/utils/new-errand";
import type { Point } from "@/lib/utils/new-order";

export type ErrandValues = {
  details: string;
  pickupAddress: string;
  pickupPin: Point | null;
  budget: string;
  payer: Payer | null;
};

type Props = {
  kind: ErrandKind;
  values: ErrandValues;
  onChange: (patch: Partial<ErrandValues>) => void;
  maxPurchase?: number | null;
  mapCenter: Point;
};

const multiline = { minHeight: 80, textAlignVertical: "top" } as const;

// «Buy and bring» / parcel part of the new-order form, in place of the merchant and the dishes.
export function ErrandFields({ kind, values, onChange, maxPurchase, mapCenter }: Props) {
  const { t } = useTranslation();
  const parcel = kind === "PARCEL";
  return (
    <View style={{ gap: space[3] }}>
      <DText variant="caption" color="inkMuted">{t("errand.forbidden")}</DText>
      <Field label={t(parcel ? "errand.whatParcel" : "errand.whatShopping")}>
        <TextField value={values.details} onChangeText={(details) => onChange({ details })} multiline maxLength={DETAILS_MAX} style={multiline} />
      </Field>
      <Field label={t(parcel ? "errand.pickupFrom" : "errand.buyAt")}>
        <TextField value={values.pickupAddress} onChangeText={(pickupAddress) => onChange({ pickupAddress })} multiline={parcel} style={parcel ? { minHeight: 64, textAlignVertical: "top" } : undefined} />
      </Field>
      {parcel ? (
        <>
          <PinMap label={t("errand.pickupPin")} hint={values.pickupPin ? t("neworder.pinHint") : t("neworder.pinMissing")} pin={values.pickupPin ?? mapCenter} onChange={(pickupPin) => onChange({ pickupPin })} focusKey="pickup" />
          <DText variant="label" color="inkMuted">{t("errand.payer").toUpperCase()}</DText>
          {(["SENDER", "RECIPIENT"] as const).map((p) => (
            <OptionRow key={p} title={t(`errand.payerOf.${p}`)} checked={values.payer === p} onPress={() => onChange({ payer: p })} />
          ))}
        </>
      ) : (
        <Field label={t("errand.budget")} hint={maxPurchase != null ? t("errand.budgetMax", { sum: formatPrice(maxPurchase, t("common.currency")) }) : undefined}>
          <TextField value={values.budget} onChangeText={(budget) => onChange({ budget })} keyboardType="decimal-pad" maxLength={10} />
        </Field>
      )}
    </View>
  );
}
