import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { Addon, AddonOption, Food, idList } from "@/lib/hooks/useMerchants";
import { Sheet, TextField } from "@/lib/ui/common";
import { Button, DText, formatPrice, OptionRow, QuantityStepper, space } from "@/lib/ui/dastras";
import { Field } from "@/lib/ui/form";
import { addonProblems, CartLine, PickedAddon, unitPrice } from "@/lib/utils/new-order";

// Choice of a variation, add-on options, quantity and a note for one dish.
export function ItemSheet({ food, addons, options, onAdd, onClose }: {
  food: Food | null;
  addons: readonly Addon[];
  options: readonly AddonOption[];
  onAdd: (line: Omit<CartLine, "key">) => void;
  onClose: () => void;
}) {
  return (
    <Sheet visible={!!food} title={food?.title ?? ""} onClose={onClose}>
      {food ? <ItemForm key={food._id} food={food} addons={addons} options={options} onAdd={onAdd} /> : null}
    </Sheet>
  );
}

function ItemForm({ food, addons, options, onAdd }: { food: Food; addons: readonly Addon[]; options: readonly AddonOption[]; onAdd: (line: Omit<CartLine, "key">) => void }) {
  const { t } = useTranslation();
  const variations = food.variations ?? [];
  const [variationId, setVariationId] = useState(() => (variations.find((v) => !v.isOutOfStock) ?? variations[0])?._id ?? "");
  const [chosen, setChosen] = useState<Record<string, string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);

  const variation = variations.find((v) => v._id === variationId);
  const groups = idList(variation?.addons).flatMap((id) => addons.find((a) => a._id === id) ?? []);
  const optionsOf = (g: Addon) => idList(g.options).flatMap((id) => options.find((o) => o._id === id) ?? []);

  const picked: PickedAddon[] = groups.map((g) => ({
    _id: g._id,
    title: g.title ?? "",
    options: optionsOf(g).filter((o) => chosen[g._id]?.includes(o._id)).map((o) => ({ _id: o._id, title: o.title ?? "", price: o.price ?? 0 })),
  }));
  const bad = addonProblems(groups.map((g) => ({ _id: g._id, title: g.title ?? "", min: g.quantityMinimum ?? 0, max: g.quantityMaximum ?? 0 })), picked);
  const base = { price: variation?.price ?? 0, addons: picked };

  const toggle = (g: Addon, optionId: string) =>
    setChosen((c) => {
      const cur = c[g._id] ?? [];
      const max = Math.max(g.quantityMaximum ?? 0, g.quantityMinimum ?? 0, 1);
      if (cur.includes(optionId)) return { ...c, [g._id]: cur.filter((x) => x !== optionId) };
      // A single-choice group swaps the option; a multi-choice one stops at its maximum.
      return { ...c, [g._id]: max === 1 ? [optionId] : cur.length >= max ? cur : [...cur, optionId] };
    });

  const add = () => {
    if (!variation || variation.isOutOfStock) return;
    if (bad.length) return setTried(true);
    onAdd({
      foodId: food._id,
      foodTitle: food.title ?? "",
      variationId: variation._id,
      variationTitle: variation.title ?? "",
      price: variation.price ?? 0,
      quantity,
      note,
      addons: picked.filter((a) => a.options.length),
    });
  };

  return (
    <View style={{ gap: space[3] }}>
      {variations.length > 1 ? (
        <Field label={t("neworder.variation")}>
          {variations.map((v) => (
            <OptionRow
              key={v._id}
              title={v.title ?? ""}
              sub={v.isOutOfStock ? t("neworder.outOfStock") : undefined}
              trailing={formatPrice(v.price ?? 0, t("common.currency"))}
              checked={v._id === variationId}
              onPress={() => (v.isOutOfStock ? undefined : (setVariationId(v._id), setChosen({})))}
            />
          ))}
        </Field>
      ) : null}
      {groups.map((g) => {
        const min = g.quantityMinimum ?? 0;
        const max = Math.max(g.quantityMaximum ?? 0, min);
        const sel = chosen[g._id] ?? [];
        const hint = min > 0 ? t("neworder.required", { min, max }) : t("neworder.optional", { max });
        return (
          <Field key={g._id} label={g.title ?? ""} hint={hint}>
            {optionsOf(g).map((o) => (
              <OptionRow
                key={o._id}
                multiple={max > 1}
                title={o.title ?? ""}
                trailing={o.price ? `+${formatPrice(o.price, t("common.currency"))}` : undefined}
                checked={sel.includes(o._id)}
                onPress={() => toggle(g, o._id)}
              />
            ))}
            {tried && bad.includes(g._id) ? <DText variant="caption" color="danger">{t("neworder.chooseAddon", { title: g.title ?? "" })}</DText> : null}
          </Field>
        );
      })}
      <Field label={t("neworder.itemNote")}>
        <TextField value={note} onChangeText={setNote} maxLength={255} />
      </Field>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <DText color="inkMuted">{t("neworder.quantity")}</DText>
        <QuantityStepper value={quantity} min={1} onChange={setQuantity} label={t("neworder.quantity")} decreaseLabel={t("neworder.less")} increaseLabel={t("neworder.more")} />
      </View>
      <Button
        label={t("neworder.addToCart", { price: formatPrice(unitPrice(base) * quantity, t("common.currency")) })}
        variant="primary"
        size="lg"
        block
        disabled={!variation || !!variation.isOutOfStock}
        onPress={add}
      />
    </View>
  );
}
