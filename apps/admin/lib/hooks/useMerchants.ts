import { ApolloError, useQuery } from "@apollo/client";
import i18next from "i18next";
import { Alert } from "react-native";

import { OFFICE_ADDONS, OFFICE_MENU, OFFICE_OPTIONS } from "@/lib/apollo/documents";
import type { OfficeAddonsQuery, OfficeMenuQuery, OfficeMerchantQuery, OfficeOptionsQuery } from "@/lib/gql/graphql";
import type { Strict } from "@/lib/gql/strict";

type Item<T extends readonly unknown[] | null | undefined> = NonNullable<T>[number];

export type Merchant = NonNullable<OfficeMerchantQuery["officeMerchant"]>;
export type Category = Strict<OfficeMenuQuery>["officeMenu"][number];
export type Food = Item<Category["foods"]>;
export type Variation = Item<Food["variations"]>;
export type Addon = Strict<OfficeAddonsQuery>["officeAddons"][number];
export type AddonOption = Strict<OfficeOptionsQuery>["officeOptions"][number];

// The menu changes only through this app, so cached data is shown at once and refreshed behind it.
export const useMenu = (restaurantId: string) =>
  useQuery(OFFICE_MENU, { variables: { restaurantId }, fetchPolicy: "cache-and-network" });

export const useAddons = (restaurantId: string) => {
  const variables = { restaurantId };
  const addons = useQuery(OFFICE_ADDONS, { variables, fetchPolicy: "cache-and-network" });
  const options = useQuery(OFFICE_OPTIONS, { variables, fetchPolicy: "cache-and-network" });
  return { addons, options };
};

// Shows the backend's own message (for example «Сначала удалите товары»).
export const alertError = (e: ApolloError) => Alert.alert(e.graphQLErrors?.[0]?.message || i18next.t("common.error"));

// «12,5» or «12.5» → 12.5; empty or garbage → null.
export const parseNumber = (v: string): number | null => {
  const n = Number(v.trim().replace(",", "."));
  return v.trim() && Number.isFinite(n) ? n : null;
};

// `variations.addons` and `addons.options` are JSON id lists.
export const idList = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

export const numText = (n?: number | null) => (n == null ? "" : String(n).replace(".", ","));
