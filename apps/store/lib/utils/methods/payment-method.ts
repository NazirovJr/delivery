// Codes of the backend PaymentMethod (apps/orders/models.py); unknown codes show as they are.
const PAYMENT_KEYS: Record<string, string> = {
  COD: "Payment method: COD",
  TRANSFER: "Payment method: TRANSFER",
};

export const paymentMethodLabel = (
  code: string | null | undefined,
  t: (key: string) => string,
) => {
  if (!code) return "—";
  const key = PAYMENT_KEYS[code.toUpperCase()];
  return key ? t(key) : code;
};
