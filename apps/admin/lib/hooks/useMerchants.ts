import { ApolloError, useQuery } from "@apollo/client";
import i18next from "i18next";
import { Alert } from "react-native";

import { OFFICE_ADDONS, OFFICE_MENU, OFFICE_OPTIONS } from "@/lib/apollo/documents";

export type Merchant = {
  _id: string;
  name: string;
  shopType?: { _id: string; name?: string | null } | null;
  address: string;
  location: { latitude: number; longitude: number };
  phone?: string | null;
  zone?: { _id: string; title?: string | null } | null;
  image?: string | null;
  logo?: string | null;
  deliveryTime: number;
  minimumOrder: number;
  isActive: boolean;
  isAvailable: boolean;
  openingTimes?: ({ day?: string | null; times?: ({ startTime?: string[] | null; endTime?: string[] | null } | null)[] | null } | null)[] | null;
  officeRun: boolean;
  createdByName?: string | null;
  staffCount: number;
};

export type Variation = {
  _id: string;
  title?: string | null;
  price?: number | null;
  discounted?: number | null;
  isOutOfStock?: boolean | null;
  addons?: string[] | null;
};

export type Food = {
  _id: string;
  title?: string | null;
  description?: string | null;
  image?: string | null;
  isActive?: boolean | null;
  isOutOfStock?: boolean | null;
  variations?: Variation[] | null;
};

export type Category = { _id: string; title?: string | null; foods?: Food[] | null };

export type Addon = {
  _id: string;
  title?: string | null;
  description?: string | null;
  quantityMinimum?: number | null;
  quantityMaximum?: number | null;
  options?: string[] | null;
};

export type AddonOption = { _id: string; title?: string | null; description?: string | null; price?: number | null };

// The menu changes only through this app, so cached data is shown at once and refreshed behind it.
export const useMenu = (restaurantId: string) =>
  useQuery<{ officeMenu: Category[] }>(OFFICE_MENU, { variables: { restaurantId }, fetchPolicy: "cache-and-network" });

export const useAddons = (restaurantId: string) => {
  const variables = { restaurantId };
  const addons = useQuery<{ officeAddons: Addon[] }>(OFFICE_ADDONS, { variables, fetchPolicy: "cache-and-network" });
  const options = useQuery<{ officeOptions: AddonOption[] }>(OFFICE_OPTIONS, { variables, fetchPolicy: "cache-and-network" });
  return { addons, options };
};

// Shows the backend's own message (for example «Сначала удалите товары»).
export const alertError = (e: ApolloError) => Alert.alert(e.graphQLErrors?.[0]?.message || i18next.t("common.error"));

// «12,5» or «12.5» → 12.5; empty or garbage → null.
export const parseNumber = (v: string): number | null => {
  const n = Number(v.trim().replace(",", "."));
  return v.trim() && Number.isFinite(n) ? n : null;
};

export const numText = (n?: number | null) => (n == null ? "" : String(n).replace(".", ","));
