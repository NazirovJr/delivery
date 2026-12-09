export type StoreRole = "OWNER" | "STAFF";

export type StoreFeature =
  | "wallet"
  | "earnings"
  | "bankDetails"
  | "menuEdit"
  | "profileEdit"
  | "workSchedule"
  | "staff";

// What a STAFF (cashier) account must not see; the server enforces the same list.
const OWNER_ONLY: readonly StoreFeature[] = [
  "wallet",
  "earnings",
  "bankDetails",
  "menuEdit",
  "profileEdit",
  "workSchedule",
  "staff",
];

// An unknown role is treated as the owner: the server rejects anything not allowed anyway.
export const parseRole = (value?: string | null): StoreRole => (value === "STAFF" ? "STAFF" : "OWNER");

export const canUse = (role: StoreRole, feature: StoreFeature) =>
  role === "OWNER" || !OWNER_ONLY.includes(feature);

export const isForbiddenMessage = (message?: string | null) => /forbidden/i.test(message ?? "");

export const roleErrorText = (message: string | undefined, t: (key: string) => string) =>
  isForbiddenMessage(message) ? t("This action is available to the owner") : message || t("Something went wrong");

export const roleStorageKey = (storeIdKey: string) => `${storeIdKey}-role`;
