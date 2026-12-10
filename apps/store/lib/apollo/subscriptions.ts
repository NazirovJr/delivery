import { gql } from "@apollo/client";

export const SUBSCRIBE_PLACE_ORDER = gql`
  subscription SubscribePlaceOrder($restaurant: String!) {
    subscribePlaceOrder(restaurant: $restaurant) {
      userId
      origin
      order {
        _id
        id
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
        completionTime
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
  }
`;
