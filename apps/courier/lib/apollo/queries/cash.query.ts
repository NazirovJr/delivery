import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";

export const RIDER_CASH: TypedDocumentNode<G.RiderCashQuery, G.RiderCashQueryVariables> = gql`
  query RiderCash {
    riderCash {
      cashHeld
      cashCollectedToday
      pendingTransfers
      cashLimit
      handIns {
        _id
        amount
        note
        createdAt
        receivedByName
      }
      recentOrders {
        _id
        orderId
        orderAmount
        paymentMethod
        transferStatus
        deliveredAt
        restaurant {
          _id
          name
        }
      }
    }
  }
`;
