import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";

export const GET_ORDERS: TypedDocumentNode<G.OrdersQuery, G.OrdersQueryVariables> =
  // @multi-vendor-only
  gql`
    query Orders {
      restaurantOrders {
        _id
        orderId
        id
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
          details
          label
        }
        items {
          _id
          id
          title
          description
          image
          quantity
          specialInstructions

          variation {
            _id
            id
            title
            price
            discounted
          }
          addons {
            _id
            id
            options {
              _id
              id
              title
              description
              price
            }
            description
            title
            quantityMinimum
            quantityMaximum
          }
          specialInstructions
          isActive
          createdAt
          updatedAt
        }
        user {
          _id
          name
          phone
          email
        }
        paymentMethod
        recipientName
        source
        paidAmount
        orderAmount
        orderStatus
        tipping
        taxationAmount
        status
        paymentStatus
        reason
        isActive
        createdAt
        orderDate
        pickedAt
        deliveryCharges
        isPickedUp
        ownDelivery
        preparationTime
        eta {
          phase
          source
          readyAt
          estimatedArrivalAt
          windowStartAt
          windowEndAt
          calculatedAt
          lastLocationAt
        }
        acceptedAt
        readyAt
        scheduledFor
        releasedAt
        isRinged
        instructions
        rider {
          _id
          name
          username
          available
        }
        discountAmount
        canRate
        myRatings {
          target
          stars
          comment
        }
        riderRating {
          average
          count
        }
        customerRating {
          average
          count
        }
      }
    }
  `;

export const GET_ORDERS_SINGLE_VENDOR = gql`
  query SingleVendorStoreOrders($offset: Int, $limit: Int) {
    restaurantOrders(offset: $offset, limit: $limit) {
      _id
      orderId
      id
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
        details
        label
      }
      items {
        _id
        id
        title
        description
        image
        quantity
        specialInstructions
        variation {
          _id
          id
          title
          price
          discounted
        }
        addons {
          _id
          id
          options {
            _id
            id
            title
            description
            price
          }
          description
          title
          quantityMinimum
          quantityMaximum
        }
        isActive
        createdAt
        updatedAt
      }
      user {
        _id
        name
        phone
        email
      }
      paymentMethod
      recipientName
      source
      paidAmount
      orderAmount
      orderStatus
      tipping
      taxationAmount
      status
      paymentStatus
      reason
      isActive
      createdAt
      orderDate
      pickedAt
      deliveryCharges
      isPickedUp
      ownDelivery
      preparationTime
      acceptedAt
      readyAt
      scheduledFor
      releasedAt
      isRinged
      instructions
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
        available
      }
      canRate
      myRatings {
        target
        stars
        comment
      }
      riderRating {
        average
        count
      }
      customerRating {
        average
        count
      }
    }
  }
`;
