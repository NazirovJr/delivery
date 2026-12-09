import { gql, InMemoryCache } from "@apollo/client";

import { createCache } from "@/lib/apollo";
import { applyOrderEvent, belongsTo } from "@/lib/apollo/order-cache";

jest.mock("expo-secure-store", () => ({}));
jest.mock("expo-router", () => ({ router: {} }));
jest.mock("@/environment", () => ({ GRAPHQL_URL: "http://x/graphql", WS_GRAPHQL_URL: "ws://x/graphql" }));
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: async () => null }));

// Only the fields the tests look at; the event fragment is wider, so Apollo's "missing field" logs are muted.
const OFFICE_ORDERS = gql`
  query OfficeOrders($queue: String!, $limit: Int, $offset: Int) {
    officeOrders(queue: $queue, limit: $limit, offset: $offset) {
      _id
      orderStatus
      createdAt
    }
  }
`;
type Rows = { officeOrders: { _id: string; orderStatus: string }[] };
beforeAll(() => {
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});

const order = (id: string, status: string, at: string, extra: Record<string, unknown> = {}) =>
  ({
    __typename: "Order",
    _id: id,
    orderId: `N-${id}`,
    orderStatus: status,
    createdAt: at,
    isPickedUp: false,
    restaurant: { __typename: "Restaurant", _id: "r1", name: "R", officeRun: true },
    rider: null,
    ...extra,
  }) as never;

const ids = (cache: InMemoryCache, queue: string) =>
  (cache.readQuery<Rows>({ query: OFFICE_ORDERS, variables: { queue, limit: 30 } })?.officeOrders ?? []).map((o) => o._id);

// Fills the cache the way a query would, with minimal rows (missing fields are tolerated by writeQuery in tests).
const seed = (cache: InMemoryCache, queue: string, rows: unknown[]) =>
  cache.writeQuery({ query: OFFICE_ORDERS, variables: { queue, limit: 30 }, data: { officeOrders: rows } as never });

describe("belongsTo", () => {
  it("mirrors the backend queues", () => {
    expect(belongsTo("officeQueue", order("1", "PENDING", "a"))).toBe(true);
    expect(belongsTo("officeQueue", order("1", "PENDING", "a", { restaurant: { officeRun: false } }))).toBe(false);
    expect(belongsTo("unassigned", order("1", "ACCEPTED", "a"))).toBe(true);
    expect(belongsTo("unassigned", order("1", "ACCEPTED", "a", { rider: { _id: "9" } }))).toBe(false);
    expect(belongsTo("active", order("1", "DELIVERED", "a"))).toBe(false);
    expect(belongsTo("active", order("1", "PICKED", "a"))).toBe(true);
  });
});

describe("applyOrderEvent", () => {
  it("moves an order between queues without refetching", () => {
    const cache = createCache();
    seed(cache, "officeQueue", [order("1", "PENDING", "2026-01-02")]);
    seed(cache, "unassigned", []);
    seed(cache, "active", [order("1", "PENDING", "2026-01-02")]);

    applyOrderEvent(cache, order("1", "ACCEPTED", "2026-01-02"));

    expect(ids(cache, "officeQueue")).toEqual([]);
    expect(ids(cache, "unassigned")).toEqual(["1"]);
    expect(ids(cache, "active")).toEqual(["1"]);
    expect(cache.readQuery<Rows>({ query: OFFICE_ORDERS, variables: { queue: "active", limit: 30 } })?.officeOrders[0].orderStatus).toBe("ACCEPTED");
  });

  it("drops a closed order and inserts a new one newest first", () => {
    const cache = createCache();
    seed(cache, "active", [order("2", "PICKED", "2026-01-03"), order("1", "PICKED", "2026-01-01")]);

    applyOrderEvent(cache, order("1", "DELIVERED", "2026-01-01"));
    expect(ids(cache, "active")).toEqual(["2"]);

    applyOrderEvent(cache, order("3", "ASSIGNED", "2026-01-02"));
    applyOrderEvent(cache, order("4", "ASSIGNED", "2026-01-04"));
    expect(ids(cache, "active")).toEqual(["4", "2", "3"]);
  });
});

describe("paged field policy", () => {
  it("appends later pages without repeats and replaces on the first page", () => {
    const cache = createCache();
    const w = (offset: number | undefined, rows: unknown[]) =>
      cache.writeQuery({ query: OFFICE_ORDERS, variables: { queue: "active", limit: 2, offset }, data: { officeOrders: rows } as never });
    const read = () => cache.readQuery<Rows>({ query: OFFICE_ORDERS, variables: { queue: "active", limit: 2 } })?.officeOrders.map((o) => o._id);
    w(undefined, [order("3", "PICKED", "c"), order("2", "PICKED", "b")]);
    w(2, [order("2", "PICKED", "b"), order("1", "PICKED", "a")]);
    expect(read()).toEqual(["3", "2", "1"]);
    w(undefined, [order("4", "PICKED", "d")]);
    expect(read()).toEqual(["4"]);
  });
});
