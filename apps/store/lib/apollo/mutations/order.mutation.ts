import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";

export const ACCEPT_ORDER: TypedDocumentNode<G.AcceptOrderMutation, G.AcceptOrderMutationVariables> = gql`
  mutation AcceptOrder($_id: String!, $time: String) {
    acceptOrder(_id: $_id, time: $time) {
      _id
      orderStatus
      preparationTime
      eta {
        phase source readyAt estimatedArrivalAt windowStartAt windowEndAt calculatedAt lastLocationAt
      }
    }
  }
`;

export const CANCEL_ORDER: TypedDocumentNode<G.CancelOrderMutation, G.CancelOrderMutationVariables> = gql`
  mutation CancelOrder($_id: String!, $reason: String!) {
    cancelOrder(_id: $_id, reason: $reason) {
      _id
      orderStatus
      eta {
        phase source readyAt estimatedArrivalAt windowStartAt windowEndAt calculatedAt lastLocationAt
      }
    }
  }
`;

export const MUTATE_ORDER_RING: TypedDocumentNode<G.MuteRingMutation, G.MuteRingMutationVariables> = gql`
  mutation muteRing($orderId: String) {
    muteRing(orderId: $orderId)
  }
`;

export const PICK_UP_ORDER: TypedDocumentNode<G.OrderPickedUpMutation, G.OrderPickedUpMutationVariables> = gql`
  mutation OrderPickedUp($_id: String!) {
    orderPickedUp(_id: $_id) {
      _id
      orderStatus
      eta {
        phase source readyAt estimatedArrivalAt windowStartAt windowEndAt calculatedAt lastLocationAt
      }
    }
  }
`;

export const STORE_ORDER_READY: TypedDocumentNode<G.StoreOrderReadyMutation, G.StoreOrderReadyMutationVariables> = gql`
  mutation StoreOrderReady($orderId: ID!) {
    storeOrderReady(orderId: $orderId) {
      _id
      orderStatus
      readyAt
    }
  }
`;
