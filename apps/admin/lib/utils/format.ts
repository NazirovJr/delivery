type Money = { price?: number | null; discounted?: number | null };

// Unit price of a line: the discounted price when there is one, plus the chosen add-on options.
export const itemTotal = (item: {
  quantity?: number | null;
  variation?: Money | null;
  addons?: { options?: { price?: number | null }[] | null }[] | null;
}) => {
  const v = item.variation;
  const base = v?.discounted || v?.price || 0;
  const extras = (item.addons ?? []).reduce(
    (sum, a) => sum + (a.options ?? []).reduce((s, o) => s + (o.price ?? 0), 0),
    0,
  );
  return (base + extras) * (item.quantity ?? 1);
};
