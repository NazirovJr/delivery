import { gql } from "@apollo/client";

// Dastras additions (not in Enatega's API): the merchant edits its own menu and staff.
export const STORE_MENU = gql`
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

export const STORE_STAFF = gql`
  query StoreStaff {
    storeStaff {
      _id
      username
      name
      isMe
    }
  }
`;
