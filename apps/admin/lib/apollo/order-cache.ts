import type { ApolloCache, Reference } from "@apollo/client";

import type { OfficeOrderFieldsFragment } from "@/lib/gql/graphql";

import { ORDER_FIELDS } from "./documents";

export const ORDERS_PAGE = 30;

type EventOrder = OfficeOrderFieldsFragment;

const ACTIVE = ["PENDING", "ACCEPTED", "ASSIGNED", "PICKED"];

// Mirrors _queue() in backend/apps/api/resolvers/office.py for the queues the Orders tab shows.
export function belongsTo(queue: string, o: EventOrder): boolean {
  switch (queue) {
    case "officeQueue":
      return o.orderStatus === "PENDING" && !!o.restaurant?.officeRun;
    case "pending":
      return o.orderStatus === "PENDING";
    case "unassigned":
      return o.orderStatus === "ACCEPTED" && !o.isPickedUp && !o.rider && !o.ownDelivery;
    case "active":
      return ACTIVE.includes(o.orderStatus ?? "");
    default:
      return false;
  }
}

// Writes the order from an event into the cache and moves it between the cached queues, newest first.
// A queue that is paged and not fully loaded gets the order only if it falls inside the loaded part.
export function applyOrderEvent(cache: ApolloCache<unknown>, order: EventOrder) {
  const id = cache.identify({ __typename: "Order", _id: order._id });
  if (!id) return;
  cache.writeFragment({ id, fragment: ORDER_FIELDS, fragmentName: "OfficeOrderFields", data: order });
  cache.modify({
    fields: {
      officeOrders(value, { storeFieldName, readField, toReference }) {
        const queue = /"queue":"([^"]+)"/.exec(storeFieldName)?.[1];
        if (!queue) return value;
        const existing = Array.isArray(value) ? (value as readonly Reference[]) : [];
        const rows = existing.filter((r) => readField("_id", r) !== order._id);
        if (!belongsTo(queue, order)) return rows.length === existing.length ? existing : rows;
        const ref = toReference(id);
        if (!ref) return existing;
        const at = rows.findIndex((r) => String(readField("createdAt", r) ?? "") < (order.createdAt ?? ""));
        if (at === -1) {
          // Newest-first, so "after everything loaded": may belong to a page that is not loaded yet.
          return existing.length >= ORDERS_PAGE ? existing : [...rows, ref];
        }
        return [...rows.slice(0, at), ref, ...rows.slice(at)];
      },
    },
  });
}
