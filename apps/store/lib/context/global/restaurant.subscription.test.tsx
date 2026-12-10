import {
  ApolloClient,
  ApolloLink,
  ApolloProvider,
  InMemoryCache,
  Observable,
} from "@apollo/client";
import { getMainDefinition } from "@apollo/client/utilities";
import { DocumentNode, FieldNode, SelectionSetNode } from "graphql";
import React, { useContext } from "react";
import TestRenderer, { act } from "react-test-renderer";

import {
  GET_ORDERS,
  GET_ORDERS_SINGLE_VENDOR,
} from "@/lib/apollo/queries/orders";
import { SUBSCRIBE_PLACE_ORDER } from "@/lib/apollo/subscriptions";
import { getStoreId } from "@/lib/services";
import RestaurantProvider from "./restaurant";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn().mockResolvedValue(null),
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
}));
jest.mock("@/lib/services", () => ({ getStoreId: jest.fn() }));
let mockSingleVendor = false;
jest.mock("@/lib/context/global/store-mode.context", () => ({
  useStoreMode: () => ({
    isSingleVendor: mockSingleVendor,
    storeIdKey: "store-id",
  }),
}));

const LISTS = new Set([
  "restaurantOrders",
  "items",
  "addons",
  "options",
  "coordinates",
  "myRatings",
]);

// A result shaped by the document: every selected field present, so a missing field means a missing selection.
const fake = (
  set: SelectionSetNode | undefined,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const sel of set?.selections ?? []) {
    const f = sel as FieldNode;
    const key = f.name.value;
    if (key in overrides) out[key] = overrides[key];
    else if (f.selectionSet) {
      const one = fake(f.selectionSet);
      out[key] = LISTS.has(key) ? [one] : one;
    } else out[key] = key === "coordinates" ? "0" : "x";
  }
  return out;
};

const field = (set: SelectionSetNode | undefined, name: string) =>
  set?.selections.find(
    (s) => (s as FieldNode).name.value === name,
  ) as FieldNode;

const root = (doc: DocumentNode) =>
  (getMainDefinition(doc) as { selectionSet: SelectionSetNode }).selectionSet
    .selections[0] as FieldNode;

// The order as the subscription sends it: only the fields its document selects.
const pushedOrder = (id: string) =>
  fake(field(root(SUBSCRIBE_PLACE_ORDER).selectionSet, "order").selectionSet, {
    _id: id,
    orderStatus: "PENDING",
  });

// The list query and the subscription must select the same order fields: an event that lacks one
// leaves the cached list incomplete and Apollo falls back to a network request before the order shows.
describe.each([
  ["multi-vendor", false, GET_ORDERS],
  ["single-vendor", true, GET_ORDERS_SINGLE_VENDOR],
] as const)("%s store", (_name, singleVendor, listQuery) => {
  it("a new order from the subscription shows in the list without a refetch", async () => {
    mockSingleVendor = singleVendor;
    jest.mocked(getStoreId).mockResolvedValue("restaurant-1");
    let push: (value: unknown) => void = () => {};
    const requests: string[] = [];
    const link = new ApolloLink((operation) => {
      const def = getMainDefinition(operation.query);
      requests.push(
        `${def.kind === "OperationDefinition" ? def.operation : "?"}`,
      );
      if (
        def.kind === "OperationDefinition" &&
        def.operation === "subscription"
      ) {
        return new Observable((observer) => {
          push = (value) => observer.next({ data: value } as never);
        });
      }
      const existing = fake(root(listQuery).selectionSet, {
        _id: "old",
        orderStatus: "DELIVERED",
      });
      return Observable.of({ data: { restaurantOrders: [existing] } } as never);
    });
    const client = new ApolloClient({ link, cache: new InMemoryCache() });

    let seen: { _id: string }[] = [];
    const Probe = () => {
      const ctx = useContext(RestaurantProvider.Context);
      seen = (ctx.data?.restaurantOrders ?? []) as never;
      return null;
    };
    await act(async () => {
      TestRenderer.create(
        <ApolloProvider client={client}>
          <RestaurantProvider.Provider>
            <Probe />
          </RestaurantProvider.Provider>
        </ApolloProvider>,
      );
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(seen.map((o) => o._id)).toEqual(["old"]);
    const queriesBefore = requests.filter((r) => r === "query").length;

    await act(async () => {
      push({
        subscribePlaceOrder: {
          userId: "u",
          origin: "new",
          order: pushedOrder("new-1"),
        },
      });
      await new Promise((r) => setTimeout(r, 100));
    });

    expect(seen.map((o) => o._id)).toEqual(["new-1", "old"]);
    expect(requests.filter((r) => r === "query").length).toBe(queriesBefore);
  });
});
