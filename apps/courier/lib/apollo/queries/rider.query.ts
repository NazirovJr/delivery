import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";
import type { Strict } from "@/lib/gql/strict";

export const RIDER_BY_ID: TypedDocumentNode<Strict<G.RiderWalletQuery>, G.RiderWalletQueryVariables> = gql`
  query RiderWallet($id: String!) {
    rider(id: $id) {
      _id
      location {
        coordinates
      }
      zone {
        _id
      }
      currentWalletAmount
      totalWalletAmount
      withdrawnWalletAmount
    }
  }
`;

export const RIDER_TRANSACTIONS_HISTORY: TypedDocumentNode<Strict<G.TransactionHistoryQuery>, G.TransactionHistoryQueryVariables> = gql`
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

export const RIDER_CURRENT_WITHDRAW_REQUEST: TypedDocumentNode<Strict<G.RiderCurrentWithdrawRequestQuery>, G.RiderCurrentWithdrawRequestQueryVariables> = gql`
  query RiderCurrentWithdrawRequest($riderId: String) {
    riderCurrentWithdrawRequest(riderId: $riderId) {
      _id
      requestAmount
      status
      createdAt
    }
  }
`;

export const RIDER_PROFILE: TypedDocumentNode<G.RiderQuery, G.RiderQueryVariables> = gql`
  query rider($id: String!) {
    rider(id: $id) {
      accountNumber
      assigned
      available
      _id
      zone {
        _id
      }
      bussinessDetails {
        bankName
        accountName
        accountCode
        accountNumber
      }
      createdAt
      currentWalletAmount
      email
      image
      isActive
      vehicleType
      location {
        coordinates
      }
      name
      phone
      totalWalletAmount
      updatedAt
      username
      withdrawnWalletAmount
      location {
        coordinates
      }
      isActive
      licenseDetails {
        expiryDate
        image
        number
      }
      vehicleDetails {
        image
        number
      }
      timeZone
      workSchedule {
        day
        enabled
        slots {
          startTime
          endTime
        }
      }
    }
  }
`;

export const RIDER_ORDERS = gql`
  query RiderOrders {
    riderOrders {
      _id
      orderId
      createdAt
      acceptedAt
      readyAt
      scheduledFor
      arrivedAt
      noAnswerAt
      pickedAt
      assignedAt
      isPickedUp
      deliveredAt
      expectedTime
      deliveryCharges
      restaurant {
        _id
        name
        image
        address
        location {
          coordinates
        }
      }
      deliveryAreaTitle
      deliveryAddress {
        location {
          coordinates
        }
        deliveryAddress
        label
        details
        voiceUrl
      }
      items {
        _id
        title
        food
        description
        image
        quantity
        variation {
          _id
          title
          price
        }
        addons {
          _id
          options {
            _id
            title
            price
          }
          title
          description
          quantityMinimum
          quantityMaximum
        }
        isActive
        createdAt
      }
      user {
        _id
        name
        phone
      }
      paymentMethod
      recipientName
      recipientPhone
      source
      paidAmount
      orderAmount
      amountToCollect
      kind
      errandDetails
      pickupAddress
      pickupLocation {
        coordinates
      }
      errandBudget
      purchaseAmount
      pendingChange { _id kind text lineTitle amount askedBy }
      payer
      paymentStatus
      orderStatus
      tipping
      taxationAmount
      reason
      instructions
      isRiderRinged
      preparationTime
      eta {
        phase
        source
        readyAt
        baseArrivalAt
        estimatedArrivalAt
        windowStartAt
        windowEndAt
        durationSeconds
        distanceMeters
        encodedPolyline
        calculatedAt
        lastLocationAt
        version
      }
      rider {
        _id
        name
        username
      }
      canRate
      myRatings {
        target
        stars
        comment
      }
      customerRating {
        average
        count
      }
    }
  }
`;

// Keep the production multivendor document above unchanged. The single-vendor
// backend uses orderState as the authoritative lifecycle field, while retaining
// orderStatus only as a legacy compatibility field.
export const SINGLE_VENDOR_RIDER_ORDERS: TypedDocumentNode<G.SingleVendorRiderOrdersQuery, G.SingleVendorRiderOrdersQueryVariables> = gql`
  query SingleVendorRiderOrders($limit: Int, $offset: Int) {
    riderOrders(limit: $limit, offset: $offset) {
      _id
      orderId
      createdAt
      acceptedAt
      readyAt
      scheduledFor
      arrivedAt
      noAnswerAt
      pickedAt
      assignedAt
      isPickedUp
      deliveredAt
      expectedTime
      deliveryCharges
      restaurant {
        _id
        name
        image
        address
        location {
          coordinates
        }
      }
      deliveryAreaTitle
      deliveryAddress {
        location {
          coordinates
        }
        deliveryAddress
        label
        details
      }
      items {
        _id
        title
        food
        description
        image
        quantity
        variation {
          _id
          title
          price
        }
        addons {
          _id
          options {
            _id
            title
            price
          }
          title
          description
          quantityMinimum
          quantityMaximum
        }
        isActive
        createdAt
      }
      user {
        _id
        name
        phone
      }
      paymentMethod
      transferStatus
      recipientName
      recipientPhone
      source
      paidAmount
      orderAmount
      amountToCollect
      kind
      errandDetails
      pickupAddress
      pickupLocation {
        coordinates
      }
      errandBudget
      purchaseAmount
      pendingChange { _id kind text lineTitle amount askedBy }
      payer
      paymentStatus
      orderStatus
      orderState
      tipping
      taxationAmount
      reason
      instructions
      isRiderRinged
      preparationTime
      eta {
        phase
        source
        readyAt
        baseArrivalAt
        estimatedArrivalAt
        windowStartAt
        windowEndAt
        durationSeconds
        distanceMeters
        encodedPolyline
        calculatedAt
        lastLocationAt
        version
      }
      rider {
        _id
        name
        username
      }
      canRate
      myRatings {
        target
        stars
        comment
      }
      customerRating {
        average
        count
      }
    }
  }
`;

export const RIDER_MY_RATING: TypedDocumentNode<G.RiderMyRatingQuery, G.RiderMyRatingQueryVariables> = gql`
  query RiderMyRating {
    riderMyRating {
      average
      count
      reviews {
        stars
        comment
        authorRole
        createdAt
      }
    }
  }
`;

export const MY_COMPLAINTS: TypedDocumentNode<G.MyComplaintsQuery, G.MyComplaintsQueryVariables> = gql`
  query MyComplaints($limit: Int, $offset: Int) {
    myComplaints(limit: $limit, offset: $offset) {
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
