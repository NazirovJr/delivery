import { useMutation } from "@apollo/client";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { CANCEL_ORDER_CHANGE, PROPOSE_ORDER_CHANGE } from "@/lib/apollo/mutations/order.mutation";
import { Button, Chip, DText, formatPrice, radius, type, useDastras } from "@/lib/ui/dastras";
import { FlashMessageComponent } from "@/lib/ui/useable-components";
import type { IOrder } from "@/lib/utils/interfaces/order.interface";
import { buildChange, canOfferChange } from "@/lib/utils/order-change";

// Offers the customer a replacement or an extra cost; they answer in their app.
export function ChangeBox({ order }: { order: IOrder }) {
  const { c } = useDastras();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [lineId, setLineId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sum, setSum] = useState("");

  const onError = (error: { message: string }) => FlashMessageComponent({ message: error.message });
  const [propose, { loading: proposing }] = useMutation(PROPOSE_ORDER_CHANGE, { onError });
  const [cancel, { loading: cancelling }] = useMutation(CANCEL_ORDER_CHANGE, { onError });

  const pending = order.pendingChange;
  if (pending) {
    return (
      <View className="gap-2 rounded-2xl p-3" style={{ backgroundColor: c.saffronSoft }}>
        <DText variant="bodyStrong">{t("Waiting for the customer's answer. No answer? Call them.")}</DText>
        <DText>
          {[pending.lineTitle, pending.text, pending.amount != null ? formatPrice(pending.amount) : null]
            .filter(Boolean)
            .join(" · ")}
        </DText>
        {pending.askedBy === "RIDER" && (
          <Button
            label={t("Withdraw the offer")}
            variant="secondary"
            block
            loading={cancelling}
            disabled={cancelling}
            onPress={() => cancel({ variables: { id: pending._id! } })}
          />
        )}
      </View>
    );
  }
  if (!canOfferChange(order)) return null;
  if (!open) {
    return <Button label={t("Offer a replacement or extra cost")} variant="secondary" block onPress={() => setOpen(true)} />;
  }

  // errands have no menu items: only an extra cost
  const lines = order.kind === "SHOPPING" ? [] : (order.items ?? []);
  const request = buildChange({ lineId, text, sum });
  const inputStyle = [
    type.body,
    { color: c.ink, borderRadius: radius.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, padding: 12 },
  ];

  const send = async () => {
    if (!request) return;
    const result = await propose({ variables: { orderId: order._id, ...request } });
    if (!result.data) return;
    setOpen(false);
    setLineId(null);
    setText("");
    setSum("");
  };

  return (
    <View className="gap-2 rounded-2xl p-3" style={{ backgroundColor: c.surfaceSunken }}>
      {lines.length > 0 && (
        <>
          <DText variant="label" color="inkMuted">
            {t("Which item is missing")}
          </DText>
          <View className="flex-row flex-wrap gap-2">
            <Chip label={t("Extra cost only")} selected={!lineId} onPress={() => setLineId(null)} />
            {lines.map((item) => (
              <Chip
                key={item._id}
                label={`${item.quantity} × ${item.title}`}
                selected={lineId === item._id}
                onPress={() => setLineId(item._id ?? null)}
              />
            ))}
          </View>
        </>
      )}
      <BottomSheetTextInput
        value={text}
        onChangeText={setText}
        maxLength={150}
        placeholder={t("What you offer")}
        placeholderTextColor={c.inkMuted}
        style={inputStyle}
      />
      <BottomSheetTextInput
        value={sum}
        onChangeText={setSum}
        keyboardType="decimal-pad"
        maxLength={8}
        placeholder={lineId ? t("Price of the replacement in all") : t("Extra sum")}
        placeholderTextColor={c.inkMuted}
        style={inputStyle}
      />
      {!!lineId && (
        <DText variant="caption" color="inkMuted">
          {t("Leave both fields empty to remove the item")}
        </DText>
      )}
      <Button label={t("Ask the customer")} variant="primary" block loading={proposing} disabled={proposing || !request} onPress={send} />
      <Button label={t("Cancel")} variant="quiet" block disabled={proposing} onPress={() => setOpen(false)} />
    </View>
  );
}
