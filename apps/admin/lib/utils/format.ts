import i18next from "i18next";

const p2 = (n: number) => String(n).padStart(2, "0");

// «07.12.2026», «14:05»: day first, 24-hour clock, device time zone.
export const fmtDate = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`;
};

export const fmtTime = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${p2(d.getHours())}:${p2(d.getMinutes())}`;
};

export const fmtDateTime = (iso?: string | null) => (iso ? `${fmtDate(iso)} ${fmtTime(iso)}`.trim() : "");

// «Сегодня, 14:05» for today, «07.12.2026 14:05» otherwise.
export const fmtWhen = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay ? `${i18next.t("common.today")}, ${fmtTime(iso)}` : fmtDateTime(iso);
};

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
