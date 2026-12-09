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

export const STORE_ORDER_DELIVERED: TypedDocumentNode<G.StoreOrderDeliveredMutation, G.StoreOrderDeliveredMutationVariables> = gql`
  mutation StoreOrderDelivered($orderId: ID!) {
    storeOrderDelivered(orderId: $orderId) {
      _id
      orderStatus
    }
  }
`;

export const RATE_ORDER: TypedDocumentNode<G.RateOrderMutation, G.RateOrderMutationVariables> = gql`
  mutation RateOrder($orderId: ID!, $target: String!, $stars: Int!, $comment: String) {
    rateOrder(orderId: $orderId, target: $target, stars: $stars, comment: $comment) {
      orderId
      canRate
      myRatings {
        target
        stars
        comment
      }
    }
  }
`;

export const FILE_COMPLAINT: TypedDocumentNode<G.FileComplaintMutation, G.FileComplaintMutationVariables> = gql`
  mutation FileComplaint($orderId: ID!, $about: String!, $category: String!, $text: String!) {
    fileComplaint(orderId: $orderId, about: $about, category: $category, text: $text) {
      _id
      orderId
      about
      category
      text
      status
      resolution
      createdAt
    }
  }
`;
