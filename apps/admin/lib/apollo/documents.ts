import { gql } from "@apollo/client";

// Shapes follow docs/office.md section 5 exactly.

const ORDER_FIELDS = gql`
  fragment OfficeOrderFields on Order {
    _id
    orderId
    orderStatus
    orderAmount
    deliveryCharges
    tipping
    taxationAmount
    discountAmount
    paymentMethod
    deliveryType
    isPickedUp
    instructions
    reason
    createdAt
    acceptedAt
    assignedAt
    pickedAt
    deliveredAt
    cancelledAt
    restaurant {
      _id
      name
      phone
      address
    }
    deliveryAddress {
      deliveryAddress
      details
    }
    items {
      _id
      title
      quantity
      specialInstructions
      variation {
        _id
        title
        price
        discounted
      }
      addons {
        _id
        title
        options {
          _id
          title
          price
        }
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
      phone
    }
  }
`;

const MESSAGE_FIELDS = gql`
  fragment OfficeMessageFields on OfficeMessage {
    _id
    riderId
    message
    fromOffice
    senderName
    isRead
    createdAt
  }
`;

export const OFFICE_LOGIN = gql`
  mutation OfficeLogin($username: String!, $password: String!, $notificationToken: String) {
    officeLogin(username: $username, password: $password, notificationToken: $notificationToken) {
      token
      tokenExpiry
      me {
        _id
        username
        name
        capabilities
      }
    }
  }
`;

export const OFFICE_SAVE_TOKEN = gql`
  mutation OfficeSaveToken($token: String) {
    officeSaveToken(token: $token)
  }
`;

export const OFFICE_ME = gql`
  query OfficeMe {
    officeMe {
      _id
      username
      name
      capabilities
    }
  }
`;

export const OFFICE_ORDERS = gql`
  query OfficeOrders($queue: String!) {
    officeOrders(queue: $queue) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_ORDER = gql`
  query OfficeOrder($id: ID!) {
    officeOrder(id: $id) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const RIDER_SUGGESTIONS = gql`
  query RiderSuggestions($orderId: ID!) {
    riderSuggestions(orderId: $orderId) {
      distanceKm
      activeOrders
      rider {
        _id
        name
        phone
        vehicleType
      }
    }
  }
`;

export const OFFICE_ASSIGN_RIDER = gql`
  mutation OfficeAssignRider($orderId: ID!, $riderId: ID!) {
    officeAssignRider(orderId: $orderId, riderId: $riderId) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_ACCEPT_ORDER = gql`
  mutation OfficeAcceptOrder($orderId: ID!, $minutes: Int) {
    officeAcceptOrder(orderId: $orderId, minutes: $minutes) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_REJECT_ORDER = gql`
  mutation OfficeRejectOrder($orderId: ID!, $reason: String!) {
    officeRejectOrder(orderId: $orderId, reason: $reason) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_CANCEL_ORDER = gql`
  mutation OfficeCancelOrder($orderId: ID!, $reason: String!) {
    officeCancelOrder(orderId: $orderId, reason: $reason) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_RIDERS = gql`
  query OfficeRiders($search: String, $onlineOnly: Boolean) {
    officeRiders(search: $search, onlineOnly: $onlineOnly) {
      _id
      name
      phone
      vehicleType
      available
      isActive
      locationUpdatedAt
      activeOrders
      unread
      lastMessage {
        ...OfficeMessageFields
      }
    }
  }
  ${MESSAGE_FIELDS}
`;

export const OFFICE_RIDER = gql`
  query OfficeRider($id: ID!) {
    officeRider(id: $id) {
      _id
      name
      phone
      available
      activeOrders
    }
  }
`;

export const OFFICE_CHAT = gql`
  query OfficeChat($riderId: ID!) {
    officeChat(riderId: $riderId) {
      ...OfficeMessageFields
    }
  }
  ${MESSAGE_FIELDS}
`;

export const OFFICE_SEND_MESSAGE = gql`
  mutation OfficeSendMessage($riderId: ID!, $message: String!) {
    officeSendMessage(riderId: $riderId, message: $message) {
      ...OfficeMessageFields
    }
  }
  ${MESSAGE_FIELDS}
`;

export const OFFICE_MARK_CHAT_READ = gql`
  mutation OfficeMarkChatRead($riderId: ID!) {
    officeMarkChatRead(riderId: $riderId)
  }
`;

export const DISPATCH_SETTINGS = gql`
  query DispatchSettings {
    dispatchSettings {
      mode
      officePhone
      maxRiderLoad
      unassignedAlertMinutes
    }
  }
`;

export const SET_DISPATCH_SETTINGS = gql`
  mutation SetDispatchSettings($mode: String, $officePhone: String, $maxRiderLoad: Int) {
    setDispatchSettings(mode: $mode, officePhone: $officePhone, maxRiderLoad: $maxRiderLoad) {
      mode
      officePhone
      maxRiderLoad
      unassignedAlertMinutes
    }
  }
`;

export const SUBSCRIPTION_OFFICE_ORDERS = gql`
  subscription SubscriptionOfficeOrders {
    subscriptionOfficeOrders {
      origin
      order {
        _id
        orderStatus
      }
    }
  }
`;

export const SUBSCRIPTION_OFFICE_CHAT = gql`
  subscription SubscriptionOfficeChat($riderId: ID!) {
    subscriptionOfficeChat(riderId: $riderId) {
      ...OfficeMessageFields
    }
  }
  ${MESSAGE_FIELDS}
`;

export const SUBSCRIPTION_OFFICE_INBOX = gql`
  subscription SubscriptionOfficeInbox {
    subscriptionOfficeInbox {
      ...OfficeMessageFields
    }
  }
  ${MESSAGE_FIELDS}
`;
