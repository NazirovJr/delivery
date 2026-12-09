import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";
import type { Strict } from "@/lib/gql/strict";

export const STORE_BY_ID: TypedDocumentNode<G.StoreByIdQuery, G.StoreByIdQueryVariables> = gql`
  query StoreById($restaurantId: String) {
    restaurant(id: $restaurantId) {
      zone {
        _id
      }
      location {
        coordinates
      }
      totalWalletAmount
      withdrawnWalletAmount
      currentWalletAmount
      bussinessDetails {
        bankName
        accountNumber
        accountName
        accountCode
      }
    }
  }
`;

export const STORE_EARNINGS: TypedDocumentNode<G.StoreEarningsQuery, G.StoreEarningsQueryVariables> = gql`
  query StoreEarnings {
    earnings {
      data {
        grandTotalEarnings {
          storeTotal
        }
        earnings {
          storeEarnings {
            totalEarnings
          }
        }
      }
    }
  }
`;

export const STORE_TRANSACTIONS_HISTORY: TypedDocumentNode<G.TransactionHistoryQuery, G.TransactionHistoryQueryVariables> = gql`
  query TransactionHistory {
    transactionHistory {
      data {
        status
        amountTransferred
        createdAt
      }
    }
  }
`;

export const STORE_CURRENT_WITHDRAW_REQUEST: TypedDocumentNode<G.StoreCurrentWithdrawRequestQuery, G.StoreCurrentWithdrawRequestQueryVariables> = gql`
  query StoreCurrentWithdrawRequest($storeId: String) {
    storeCurrentWithdrawRequest(storeId: $storeId) {
      _id
      requestAmount
      status
      createdAt
    }
  }
`;

export const STORE_PROFILE: TypedDocumentNode<Strict<G.StoreProfileQuery>, G.StoreProfileQueryVariables> =
  // @multi-vendor-only
  gql`
    query StoreProfile($restaurantId: String!) {
      restaurant(id: $restaurantId) {
        _id
        unique_restaurant_id
        orderId
        orderPrefix
        name
        image
        logo
        address
        username
        minimumOrder
        isActive
        isAvailable
        slug
        shareUrl
        commissionRate
        tax
        notificationToken
        enableNotification
        shopType
        phone
        ownDelivery
        role
        hasBusinessDetails
        openingTimes {
          day
          times {
            startTime
            endTime
          }
        }
      }
    }
  `;

export const STORE_PROFILE_SINGLE_VENDOR: TypedDocumentNode<Strict<G.SingleVendorStoreProfileQuery>, G.SingleVendorStoreProfileQueryVariables> = gql`
  query SingleVendorStoreProfile($restaurantId: String!) {
    restaurant(id: $restaurantId) {
      _id
      unique_restaurant_id
      orderId
      orderPrefix
      name
      image
      logo
      address
      username
      minimumOrder
      isActive
      isAvailable
      slug
      shareUrl
      commissionRate
      tax
      notificationToken
      enableNotification
      shopType
      phone
      ownDelivery
      role
      bussinessDetails {
        bankName
        accountNumber
        accountName
        accountCode
      }
      openingTimes {
        day
        times {
          startTime
          endTime
        }
      }
    }
  }
`;

export const GET_RESTAURANT_BY_ID: TypedDocumentNode<G.RestaurantByIdQuery, G.RestaurantByIdQueryVariables> = gql`
  query RestaurantById($id: String) {
    restaurant(id: $id) {
      _id
      orderId
      orderPrefix
      name
      image
      address
      location {
        coordinates
      }
      deliveryTime
      username
      isAvailable
      notificationToken
      enableNotification
      openingTimes {
        day
        times {
          startTime
          endTime
        }
      }
    }
  }
`;
