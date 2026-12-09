// The customer's landmark note, unless empty or just a copy of the address text.
export const orderLandmark = (a?: { deliveryAddress?: string | null; details?: string | null } | null): string => {
  const details = a?.details?.trim() ?? "";
  return details && details !== a?.deliveryAddress?.trim() ? details : "";
};
