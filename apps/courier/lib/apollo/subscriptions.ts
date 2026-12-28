import { gql } from "@apollo/client";

export const SUBSCRIPTION_NEW_MESSAGE =
  // @multi-vendor-only
  gql`
    subscription SubscriptionNewMessage($order: ID!) {
      subscriptionNewMessage(order: $order) {
        id
        message
        image
        user {
          id
          name
        }
        createdAt
      }
    }
  `;

export const SINGLE_VENDOR_SUBSCRIPTION_NEW_MESSAGE = gql`
  subscription SingleVendorSubscriptionNewMessage($order: ID!) {
    subscriptionNewMessage(order: $order) {
      id
      message
      user {
        id
        name
      }
      createdAt
    }
  }
`;

export const SUBSCRIPTION_ZONE_ORDERS = gql`
  subscription SubscriptionZoneOrders($zoneId: String!) {
    subscriptionZoneOrders(zoneId: $zoneId) {
      zoneId
      origin
      order {
        _id
        createdAt
        acceptedAt
        readyAt
        scheduledFor
        arrivedAt
        noAnswerAt
        expectedTime
        pickedAt
        assignedAt
        isPickedUp
        deliveredAt
        deliveryCharges
        orderId
        restaurant {
          _id
          name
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
        rider {
          _id
          name
          username
        }
      }
    }
  }
`;

export const SINGLE_VENDOR_SUBSCRIPTION_ZONE_ORDERS = gql`
  subscription SingleVendorSubscriptionZoneOrders($zoneId: String!) {
    subscriptionZoneOrders(zoneId: $zoneId) {
      zoneId
      origin
      order {
        _id
        createdAt
        acceptedAt
        readyAt
        scheduledFor
        arrivedAt
        noAnswerAt
        expectedTime
        pickedAt
        assignedAt
        isPickedUp
        deliveredAt
        deliveryCharges
        orderId
        restaurant {
          _id
          name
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
        rider {
          _id
          name
          username
        }
      }
    }
  }
`;

export const SUBSCRIPTION_ASSIGNED_RIDER = gql`
  subscription SubscriptionAssignRider($riderId: String!) {
    subscriptionAssignRider(riderId: $riderId) {
      order {
        _id
        orderId
        createdAt
        acceptedAt
        readyAt
        scheduledFor
        arrivedAt
        noAnswerAt
        pickedAt
        isPickedUp
        deliveredAt
        expectedTime
        deliveryCharges
        restaurant {
          _id
          name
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
          image
          food
          description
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
        rider {
          _id
          name
          username
        }
      }
      origin
    }
  }
`;

export const SINGLE_VENDOR_SUBSCRIPTION_ASSIGNED_RIDER = gql`
  subscription SingleVendorSubscriptionAssignRider($riderId: String!) {
    subscriptionAssignRider(riderId: $riderId) {
      order {
        _id
        orderId
        createdAt
        acceptedAt
        readyAt
        scheduledFor
        arrivedAt
        noAnswerAt
        pickedAt
        isPickedUp
        deliveredAt
        expectedTime
        deliveryCharges
        restaurant {
          _id
          name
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
          image
          food
          description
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
        rider {
          _id
          name
          username
        }
      }
      origin
    }
  }
`;

export const SUBSCRIPTION_ORDERS = gql`
  subscription SubscriptionOrder($id: String!) {
    subscriptionOrder(id: $id) {
      _id
      orderStatus
      rider {
        _id
      }
      completionTime
      preparationTime
    }
  }
`;

export const SUBSCRIPTION_OFFICE_CHAT = gql`
  subscription SubscriptionOfficeChat($riderId: ID!) {
    subscriptionOfficeChat(riderId: $riderId) {
    _id
    riderId
    message
    fromOffice
    senderName
    isRead
    createdAt
    }
  }
`;
