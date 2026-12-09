import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";

// Dastras additions (not in Enatega's API): the merchant edits its own menu and staff.
export const STORE_MENU: TypedDocumentNode<G.StoreMenuQuery, G.StoreMenuQueryVariables> = gql`
  query StoreMenu {
    storeMenu {
      _id
      title
      foods {
        _id
        title
        isActive
        isOutOfStock
        variations {
          _id
          title
          price
        }
      }
    }
  }
`;

export const STORE_STAFF: TypedDocumentNode<G.StoreStaffQuery, G.StoreStaffQueryVariables> = gql`
  query StoreStaff {
    storeStaff {
      _id
      username
      name
      isMe
      role
    }
  }
`;
