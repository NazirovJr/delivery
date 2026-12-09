import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";

export const ASSIGN_ORDER: TypedDocumentNode<G.AssignOrderMutation, G.AssignOrderMutationVariables> = gql`
  mutation AssignOrder($id: String!) {
    assignOrder(id: $id) {
      _id
      orderStatus
      rider {
        _id
        name
        username
      }
    }
  }
`;

export const UPDATE_ORDER_STATUS_RIDER: TypedDocumentNode<G.UpdateOrderStatusRiderMutation, G.UpdateOrderStatusRiderMutationVariables> = gql`
  mutation UpdateOrderStatusRider($id: String!, $status: String!) {
    updateOrderStatusRider(id: $id, status: $status) {
      _id
      orderStatus
    }
  }
`;

export const RIDER_MARK_ORDER: TypedDocumentNode<G.RiderMarkOrderMutation, G.RiderMarkOrderMutationVariables> = gql`
  mutation RiderMarkOrder($id: String!, $mark: String!) {
    riderMarkOrder(id: $id, mark: $mark) {
      _id
      orderStatus
      arrivedAt
      noAnswerAt
    }
  }
`;

export const RIDER_RELEASE_ORDER: TypedDocumentNode<G.RiderReleaseOrderMutation, G.RiderReleaseOrderMutationVariables> = gql`
  mutation RiderReleaseOrder($id: String!, $reason: String!) {
    riderReleaseOrder(id: $id, reason: $reason) {
      _id
      orderStatus
    }
  }
`;

export const cancelOrder = `#graphql
          mutation($abortOrderId: String!){
            abortOrder(id: $abortOrderId) {
              _id
              orderStatus
            }
          }`;

export const reviewOrder = gql`
  mutation ReviewOrder($order: String!, $rating: Int!, $description: String) {
    reviewOrder(
      reviewInput: { order: $order, rating: $rating, description: $description }
    ) {
      _id
      orderId
      restaurant {
        _id
        name
        image
        address
        location {
          coordinates
        }
      }
      deliveryAddress {
        location {
          coordinates
        }
        deliveryAddress
        id
      }
      items {
        _id
        title
        food
        description
        quantity
        variation {
          _id
          title
          price
          discounted
        }
        addons {
          _id
          options {
            _id
            title
            description
            price
          }
          title
          description
          quantityMinimum
          quantityMaximum
        }
      }
      user {
        _id
        name
        phone
      }
      rider {
        _id
        name
      }
      review {
        _id
      }
      paymentMethod
      paidAmount
      orderAmount
      orderStatus
      tipping
      taxationAmount
      createdAt
      completionTime
      preparationTime
      orderDate
      expectedTime
      isPickedUp
      deliveryCharges
      acceptedAt
      pickedAt
      deliveredAt
      cancelledAt
      assignedAt
    }
  }
`;

export const placeOrder = `#graphql 
  mutation PlaceOrder($restaurant:String!,$orderInput:[OrderInput!]!,$paymentMethod:String!,$couponCode:String,$tipping:Float!, $taxationAmount: Float!,$address:AddressInput!, $orderDate: String!,$isPickedUp: Boolean!, $deliveryCharges: Float!, $instructions: String){
    placeOrder(restaurant:$restaurant,orderInput: $orderInput,paymentMethod:$paymentMethod,couponCode:$couponCode,tipping:$tipping, taxationAmount: $taxationAmount, address:$address, orderDate: $orderDate,isPickedUp: $isPickedUp, deliveryCharges:$deliveryCharges, instructions: $instructions) {
      _id
      orderId
      restaurant{
        _id
        name
        image
        address
        location{coordinates}
      }
      deliveryAddress{
        location{coordinates}
        deliveryAddress
        id
      }
      items{
        _id
        title
        food
        description
        quantity
        variation{
          _id
          title
          price
          discounted
        }
        addons{
          _id
          options{
            _id
            title
            description
            price
          }
          title
          description
          quantityMinimum
          quantityMaximum
        }
      }
      user{
        _id
        name
        phone
      }
      rider{
        _id
        name
      }
      review{
        _id
      }
      paymentMethod
      paidAmount
      orderAmount
      orderStatus
      orderDate
      expectedTime
      isPickedUp
      tipping
      taxationAmount
      createdAt
      completionTime
      preparationTime
      deliveryCharges
      acceptedAt
      pickedAt
      deliveredAt
      cancelledAt
      assignedAt
      instructions
    }
  }`;
