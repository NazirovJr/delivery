import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";
import type { Strict } from "@/lib/gql/strict";

// Shapes follow docs/office.md section 5 exactly.

export const ORDER_FIELDS = gql`
  fragment OfficeOrderFields on Order {
    _id
    orderId
    orderStatus
    orderAmount
    deliveryCharges
    deliverySubsidy
    deliveryAreaTitle
    tipping
    taxationAmount
    discountAmount
    paymentMethod
    transferStatus
    deliveryType
    isPickedUp
    ownDelivery
    kind
    errandDetails
    pickupAddress
    pickupLocation {
      coordinates
    }
    errandBudget
    purchaseAmount
    payer
    amountToCollect
    instructions
    reason
    createdAt
    acceptedAt
    assignedAt
    pickedAt
    deliveredAt
    cancelledAt
    readyAt
    arrivedAt
    noAnswerAt
    scheduledFor
    releasedAt
    restaurant {
      _id
      name
      phone
      address
      officeRun
      createdByName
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
    riderRating {
      average
      count
    }
    customerRating {
      average
      count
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

const MERCHANT_FIELDS = gql`
  fragment OfficeMerchantFields on OfficeMerchant {
    _id
    name
    shopType {
      _id
      name
    }
    address
    location {
      latitude
      longitude
    }
    phone
    zone {
      _id
      title
    }
    image
    logo
    deliveryTime
    minimumOrder
    isActive
    isAvailable
    ownDelivery
    ownDeliveryFee
    openingTimes {
      day
      times {
        startTime
        endTime
      }
    }
    officeRun
    createdByName
    staffCount
    courierRating {
      average
      count
    }
    createdAt
  }
`;

const CATEGORY_FIELDS = gql`
  fragment OfficeCategoryFields on Category {
    _id
    title
    foods {
      _id
      title
      description
      image
      isActive
      isOutOfStock
      variations {
        _id
        title
        price
        discounted
        isOutOfStock
        addons
      }
    }
  }
`;

const ADDON_FIELDS = gql`
  fragment OfficeAddonFields on Addon {
    _id
    title
    description
    quantityMinimum
    quantityMaximum
    options
  }
`;

export const OFFICE_LOGIN: TypedDocumentNode<G.OfficeLoginMutation, G.OfficeLoginMutationVariables> = gql`
  mutation OfficeLogin($username: String!, $password: String!, $notificationToken: String) {
    officeLogin(username: $username, password: $password, notificationToken: $notificationToken) {
      token
      tokenExpiry
      refreshToken
      refreshTokenExpiration
      me {
        _id
        username
        name
        capabilities
      }
    }
  }
`;

export const OFFICE_SAVE_TOKEN: TypedDocumentNode<G.OfficeSaveTokenMutation, G.OfficeSaveTokenMutationVariables> = gql`
  mutation OfficeSaveToken($token: String) {
    officeSaveToken(token: $token)
  }
`;

export const OFFICE_ME: TypedDocumentNode<Strict<G.OfficeMeQuery>, G.OfficeMeQueryVariables> = gql`
  query OfficeMe {
    officeMe {
      _id
      username
      name
      capabilities
    }
  }
`;

export const OFFICE_ORDERS: TypedDocumentNode<Strict<G.OfficeOrdersQuery>, G.OfficeOrdersQueryVariables> = gql`
  query OfficeOrders($queue: String!, $limit: Int, $offset: Int) {
    officeOrders(queue: $queue, limit: $limit, offset: $offset) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_ORDER: TypedDocumentNode<Strict<G.OfficeOrderQuery>, G.OfficeOrderQueryVariables> = gql`
  query OfficeOrder($id: ID!) {
    officeOrder(id: $id) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const RIDER_SUGGESTIONS: TypedDocumentNode<Strict<G.RiderSuggestionsQuery>, G.RiderSuggestionsQueryVariables> = gql`
  query RiderSuggestions($orderId: ID!) {
    riderSuggestions(orderId: $orderId) {
      distanceKm
      activeOrders
      rider {
        _id
        name
        phone
        vehicleType
        locationUpdatedAt
      }
    }
  }
`;

export const OFFICE_ASSIGN_RIDER: TypedDocumentNode<G.OfficeAssignRiderMutation, G.OfficeAssignRiderMutationVariables> = gql`
  mutation OfficeAssignRider($orderId: ID!, $riderId: ID!) {
    officeAssignRider(orderId: $orderId, riderId: $riderId) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_ACCEPT_ORDER: TypedDocumentNode<G.OfficeAcceptOrderMutation, G.OfficeAcceptOrderMutationVariables> = gql`
  mutation OfficeAcceptOrder($orderId: ID!, $minutes: Int) {
    officeAcceptOrder(orderId: $orderId, minutes: $minutes) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_REJECT_ORDER: TypedDocumentNode<G.OfficeRejectOrderMutation, G.OfficeRejectOrderMutationVariables> = gql`
  mutation OfficeRejectOrder($orderId: ID!, $reason: String!) {
    officeRejectOrder(orderId: $orderId, reason: $reason) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_CANCEL_ORDER: TypedDocumentNode<G.OfficeCancelOrderMutation, G.OfficeCancelOrderMutationVariables> = gql`
  mutation OfficeCancelOrder($orderId: ID!, $reason: String!) {
    officeCancelOrder(orderId: $orderId, reason: $reason) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_RIDERS: TypedDocumentNode<Strict<G.OfficeRidersQuery>, G.OfficeRidersQueryVariables> = gql`
  query OfficeRiders($search: String, $onlineOnly: Boolean, $limit: Int, $offset: Int) {
    officeRiders(search: $search, onlineOnly: $onlineOnly, limit: $limit, offset: $offset) {
      _id
      name
      phone
      vehicleType
      available
      isActive
      locationUpdatedAt
      activeOrders
      unread
      cashHeld
      rating {
        average
        count
      }
      lastMessage {
        ...OfficeMessageFields
      }
    }
  }
  ${MESSAGE_FIELDS}
`;

export const OFFICE_RIDER: TypedDocumentNode<Strict<G.OfficeRiderQuery>, G.OfficeRiderQueryVariables> = gql`
  query OfficeRider($id: ID!) {
    officeRider(id: $id) {
      _id
      name
      phone
      available
      activeOrders
      rating {
        average
        count
      }
    }
  }
`;

export const OFFICE_CHAT: TypedDocumentNode<Strict<G.OfficeChatQuery>, G.OfficeChatQueryVariables> = gql`
  query OfficeChat($riderId: ID!) {
    officeChat(riderId: $riderId) {
      ...OfficeMessageFields
    }
  }
  ${MESSAGE_FIELDS}
`;

export const OFFICE_SEND_MESSAGE: TypedDocumentNode<G.OfficeSendMessageMutation, G.OfficeSendMessageMutationVariables> = gql`
  mutation OfficeSendMessage($riderId: ID!, $message: String!) {
    officeSendMessage(riderId: $riderId, message: $message) {
      ...OfficeMessageFields
    }
  }
  ${MESSAGE_FIELDS}
`;

export const OFFICE_MARK_CHAT_READ: TypedDocumentNode<G.OfficeMarkChatReadMutation, G.OfficeMarkChatReadMutationVariables> = gql`
  mutation OfficeMarkChatRead($riderId: ID!) {
    officeMarkChatRead(riderId: $riderId)
  }
`;

export const DISPATCH_SETTINGS: TypedDocumentNode<Strict<G.DispatchSettingsQuery>, G.DispatchSettingsQueryVariables> = gql`
  query DispatchSettings {
    dispatchSettings {
      mode
      officePhone
      maxRiderLoad
      unassignedAlertMinutes
    }
  }
`;

export const SET_DISPATCH_SETTINGS: TypedDocumentNode<G.SetDispatchSettingsMutation, G.SetDispatchSettingsMutationVariables> = gql`
  mutation SetDispatchSettings($mode: String, $officePhone: String, $maxRiderLoad: Int) {
    setDispatchSettings(mode: $mode, officePhone: $officePhone, maxRiderLoad: $maxRiderLoad) {
      mode
      officePhone
      maxRiderLoad
      unassignedAlertMinutes
    }
  }
`;

export const SUBSCRIPTION_OFFICE_ORDERS: TypedDocumentNode<Strict<G.SubscriptionOfficeOrdersSubscription>, G.SubscriptionOfficeOrdersSubscriptionVariables> = gql`
  subscription SubscriptionOfficeOrders {
    subscriptionOfficeOrders {
      origin
      order {
        ...OfficeOrderFields
      }
    }
  }
  ${ORDER_FIELDS}
`;

export const SUBSCRIPTION_OFFICE_CHAT: TypedDocumentNode<Strict<G.SubscriptionOfficeChatSubscription>, G.SubscriptionOfficeChatSubscriptionVariables> = gql`
  subscription SubscriptionOfficeChat($riderId: ID!) {
    subscriptionOfficeChat(riderId: $riderId) {
      ...OfficeMessageFields
    }
  }
  ${MESSAGE_FIELDS}
`;

export const SUBSCRIPTION_OFFICE_INBOX: TypedDocumentNode<Strict<G.SubscriptionOfficeInboxSubscription>, G.SubscriptionOfficeInboxSubscriptionVariables> = gql`
  subscription SubscriptionOfficeInbox {
    subscriptionOfficeInbox {
      ...OfficeMessageFields
    }
  }
  ${MESSAGE_FIELDS}
`;

export const OFFICE_HANDED_OVER: TypedDocumentNode<G.OfficeHandedOverMutation, G.OfficeHandedOverMutationVariables> = gql`
  mutation OfficeHandedOver($orderId: ID!) {
    officeHandedOver(orderId: $orderId) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_ORDER_DELIVERED: TypedDocumentNode<G.OfficeOrderDeliveredMutation, G.OfficeOrderDeliveredMutationVariables> = gql`
  mutation OfficeOrderDelivered($orderId: ID!) {
    officeOrderDelivered(orderId: $orderId) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_ORDER_READY: TypedDocumentNode<G.OfficeOrderReadyMutation, G.OfficeOrderReadyMutationVariables> = gql`
  mutation OfficeOrderReady($orderId: ID!) {
    officeOrderReady(orderId: $orderId) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_CUSTOMER_LOOKUP: TypedDocumentNode<Strict<G.OfficeCustomerLookupQuery>, G.OfficeCustomerLookupQueryVariables> = gql`
  query OfficeCustomerLookup($phone: String!) {
    officeCustomerLookup(phone: $phone) {
      user {
        _id
        name
        phone
      }
      addresses {
        _id
        label
        deliveryAddress
        details
        latitude
        longitude
      }
      ordersCount
      lastOrders {
        _id
        orderId
        restaurantName
        orderAmount
        createdAt
        deliveryAddress
        details
        latitude
        longitude
      }
    }
  }
`;

export const DELIVERY_QUOTE: TypedDocumentNode<Strict<G.DeliveryQuoteQuery>, G.DeliveryQuoteQueryVariables> = gql`
  query DeliveryQuote($restaurant: String!, $latitude: Float!, $longitude: Float!, $itemsTotal: Float) {
    deliveryQuote(restaurant: $restaurant, latitude: $latitude, longitude: $longitude, itemsTotal: $itemsTotal) {
      available
      fee
      baseFee
      freeFrom
      areaTitle
      runTimes
      nextRuns
      message
    }
  }
`;

export const OFFICE_CREATE_ORDER: TypedDocumentNode<Strict<G.OfficeCreateOrderMutation>, G.OfficeCreateOrderMutationVariables> = gql`
  mutation OfficeCreateOrder($input: OfficeOrderInput!) {
    officeCreateOrder(input: $input) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_CREATE_ERRAND: TypedDocumentNode<Strict<G.OfficeCreateErrandMutation>, G.OfficeCreateErrandMutationVariables> = gql`
  mutation OfficeCreateErrand($input: OfficeErrandInput!) {
    officeCreateErrand(input: $input) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const ERRAND_QUOTE: TypedDocumentNode<Strict<G.ErrandQuoteQuery>, G.ErrandQuoteQueryVariables> = gql`
  query ErrandQuote($kind: String!, $latitude: Float!, $longitude: Float!, $pickupLatitude: Float, $pickupLongitude: Float) {
    errandQuote(kind: $kind, latitude: $latitude, longitude: $longitude, pickupLatitude: $pickupLatitude, pickupLongitude: $pickupLongitude) {
      available
      fee
      baseFee
      freeFrom
      areaTitle
      runTimes
      nextRuns
      message
    }
  }
`;

export const OFFICE_ERRAND_SETTINGS: TypedDocumentNode<G.OfficeErrandSettingsQuery, G.OfficeErrandSettingsQueryVariables> = gql`
  query OfficeErrandSettings {
    configuration {
      _id
      errandEnabled
      errandMaxPurchase
    }
  }
`;

export const OFFICE_MERCHANTS: TypedDocumentNode<Strict<G.OfficeMerchantsQuery>, G.OfficeMerchantsQueryVariables> = gql`
  query OfficeMerchants($search: String, $limit: Int, $offset: Int) {
    officeMerchants(search: $search, limit: $limit, offset: $offset) {
      ...OfficeMerchantFields
    }
  }
  ${MERCHANT_FIELDS}
`;

export const OFFICE_MERCHANT: TypedDocumentNode<Strict<G.OfficeMerchantQuery>, G.OfficeMerchantQueryVariables> = gql`
  query OfficeMerchant($id: ID!) {
    officeMerchant(id: $id) {
      ...OfficeMerchantFields
    }
  }
  ${MERCHANT_FIELDS}
`;

export const OFFICE_ZONES: TypedDocumentNode<Strict<G.OfficeZonesQuery>, G.OfficeZonesQueryVariables> = gql`
  query OfficeZones {
    officeZones {
      _id
      title
    }
  }
`;

export const OFFICE_SHOP_TYPES: TypedDocumentNode<Strict<G.OfficeShopTypesQuery>, G.OfficeShopTypesQueryVariables> = gql`
  query OfficeShopTypes {
    officeShopTypes {
      _id
      name
    }
  }
`;

export const OFFICE_SAVE_MERCHANT: TypedDocumentNode<G.OfficeSaveMerchantMutation, G.OfficeSaveMerchantMutationVariables> = gql`
  mutation OfficeSaveMerchant($input: OfficeMerchantInput!) {
    officeSaveMerchant(input: $input) {
      ...OfficeMerchantFields
    }
  }
  ${MERCHANT_FIELDS}
`;

export const OFFICE_MENU: TypedDocumentNode<Strict<G.OfficeMenuQuery>, G.OfficeMenuQueryVariables> = gql`
  query OfficeMenu($restaurantId: ID!) {
    officeMenu(restaurantId: $restaurantId) {
      ...OfficeCategoryFields
    }
  }
  ${CATEGORY_FIELDS}
`;

export const OFFICE_SAVE_CATEGORY: TypedDocumentNode<G.OfficeSaveCategoryMutation, G.OfficeSaveCategoryMutationVariables> = gql`
  mutation OfficeSaveCategory($restaurantId: ID!, $id: ID, $title: String!) {
    officeSaveCategory(restaurantId: $restaurantId, id: $id, title: $title) {
      ...OfficeCategoryFields
    }
  }
  ${CATEGORY_FIELDS}
`;

export const OFFICE_DELETE_CATEGORY: TypedDocumentNode<G.OfficeDeleteCategoryMutation, G.OfficeDeleteCategoryMutationVariables> = gql`
  mutation OfficeDeleteCategory($id: ID!) {
    officeDeleteCategory(id: $id)
  }
`;

export const OFFICE_SAVE_FOOD: TypedDocumentNode<G.OfficeSaveFoodMutation, G.OfficeSaveFoodMutationVariables> = gql`
  mutation OfficeSaveFood($input: OfficeFoodInput!) {
    officeSaveFood(input: $input) {
      _id
    }
  }
`;

export const OFFICE_DELETE_FOOD: TypedDocumentNode<G.OfficeDeleteFoodMutation, G.OfficeDeleteFoodMutationVariables> = gql`
  mutation OfficeDeleteFood($id: ID!) {
    officeDeleteFood(id: $id)
  }
`;

export const OFFICE_ADDONS: TypedDocumentNode<Strict<G.OfficeAddonsQuery>, G.OfficeAddonsQueryVariables> = gql`
  query OfficeAddons($restaurantId: ID!) {
    officeAddons(restaurantId: $restaurantId) {
      ...OfficeAddonFields
    }
  }
  ${ADDON_FIELDS}
`;

export const OFFICE_OPTIONS: TypedDocumentNode<Strict<G.OfficeOptionsQuery>, G.OfficeOptionsQueryVariables> = gql`
  query OfficeOptions($restaurantId: ID!) {
    officeOptions(restaurantId: $restaurantId) {
      _id
      title
      description
      price
    }
  }
`;

export const OFFICE_SAVE_ADDON: TypedDocumentNode<G.OfficeSaveAddonMutation, G.OfficeSaveAddonMutationVariables> = gql`
  mutation OfficeSaveAddon($input: OfficeAddonInput!) {
    officeSaveAddon(input: $input) {
      ...OfficeAddonFields
    }
  }
  ${ADDON_FIELDS}
`;

export const OFFICE_DELETE_ADDON: TypedDocumentNode<G.OfficeDeleteAddonMutation, G.OfficeDeleteAddonMutationVariables> = gql`
  mutation OfficeDeleteAddon($id: ID!) {
    officeDeleteAddon(id: $id)
  }
`;

const PARTY_FIELDS = gql`
  fragment OfficePartyFields on PartyInfo {
    role
    id
    name
    phone
  }
`;

const COMPLAINT_FIELDS = gql`
  fragment OfficeComplaintFields on Complaint {
    _id
    orderId
    orderPk
    authorRole
    about
    category
    text
    status
    resolution
    createdAt
    closedAt
    handledBy
    author {
      ...OfficePartyFields
    }
    target {
      ...OfficePartyFields
    }
  }
  ${PARTY_FIELDS}
`;

export const OFFICE_COMPLAINTS: TypedDocumentNode<Strict<G.OfficeComplaintsQuery>, G.OfficeComplaintsQueryVariables> = gql`
  query OfficeComplaints($status: String, $limit: Int, $offset: Int) {
    officeComplaints(status: $status, limit: $limit, offset: $offset) {
      ...OfficeComplaintFields
    }
  }
  ${COMPLAINT_FIELDS}
`;

export const OFFICE_RESOLVE_COMPLAINT: TypedDocumentNode<Strict<G.OfficeResolveComplaintMutation>, G.OfficeResolveComplaintMutationVariables> = gql`
  mutation OfficeResolveComplaint($id: ID!, $resolution: String!) {
    officeResolveComplaint(id: $id, resolution: $resolution) {
      ...OfficeComplaintFields
    }
  }
  ${COMPLAINT_FIELDS}
`;

const RATING_FIELDS = gql`
  fragment OfficeRatingFields on OfficeRating {
    _id
    orderPk
    orderId
    target
    authorRole
    stars
    comment
    isActive
    createdAt
    author {
      ...OfficePartyFields
    }
    subject {
      ...OfficePartyFields
    }
  }
  ${PARTY_FIELDS}
`;

export const OFFICE_RATINGS: TypedDocumentNode<Strict<G.OfficeRatingsQuery>, G.OfficeRatingsQueryVariables> = gql`
  query OfficeRatings($target: String, $maxStars: Int, $limit: Int, $offset: Int) {
    officeRatings(target: $target, maxStars: $maxStars, limit: $limit, offset: $offset) {
      ...OfficeRatingFields
    }
  }
  ${RATING_FIELDS}
`;

export const OFFICE_HIDE_RATING: TypedDocumentNode<Strict<G.OfficeHideRatingMutation>, G.OfficeHideRatingMutationVariables> = gql`
  mutation OfficeHideRating($id: ID!, $hidden: Boolean!) {
    officeHideRating(id: $id, hidden: $hidden) {
      ...OfficeRatingFields
    }
  }
  ${RATING_FIELDS}
`;

export const OFFICE_TRANSFER_SETTINGS: TypedDocumentNode<G.OfficeTransferSettingsQuery, G.OfficeTransferSettingsQueryVariables> = gql`
  query OfficeTransferSettings {
    configuration {
      _id
      transferEnabled
    }
  }
`;

export const OFFICE_RIDER_CASH: TypedDocumentNode<Strict<G.OfficeRiderCashQuery>, G.OfficeRiderCashQueryVariables> = gql`
  query OfficeRiderCash($riderId: ID!) {
    officeRiderCash(riderId: $riderId) {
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
      }
    }
  }
`;

export const OFFICE_ACCEPT_CASH: TypedDocumentNode<G.OfficeAcceptCashMutation, G.OfficeAcceptCashMutationVariables> = gql`
  mutation OfficeAcceptCash($riderId: ID!, $amount: Float!, $note: String) {
    officeAcceptCash(riderId: $riderId, amount: $amount, note: $note) {
      _id
      amount
    }
  }
`;

export const OFFICE_TRANSFERS: TypedDocumentNode<Strict<G.OfficeTransfersQuery>, G.OfficeTransfersQueryVariables> = gql`
  query OfficeTransfers($status: String, $limit: Int) {
    officeTransfers(status: $status, limit: $limit) {
      _id
      amount
      status
      riderName
      note
      createdAt
      order {
        _id
        orderId
        restaurant {
          _id
          name
        }
      }
    }
  }
`;

export const OFFICE_REVIEW_TRANSFER: TypedDocumentNode<G.OfficeReviewTransferMutation, G.OfficeReviewTransferMutationVariables> = gql`
  mutation OfficeReviewTransfer($id: ID!, $confirm: Boolean!, $note: String) {
    officeReviewTransfer(id: $id, confirm: $confirm, note: $note) {
      _id
      status
    }
  }
`;

export const OFFICE_MARK_TRANSFER: TypedDocumentNode<G.OfficeMarkTransferMutation, G.OfficeMarkTransferMutationVariables> = gql`
  mutation OfficeMarkTransfer($orderId: ID!, $note: String) {
    officeMarkTransfer(orderId: $orderId, note: $note) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;

export const OFFICE_UNMARK_TRANSFER: TypedDocumentNode<G.OfficeUnmarkTransferMutation, G.OfficeUnmarkTransferMutationVariables> = gql`
  mutation OfficeUnmarkTransfer($orderId: ID!) {
    officeUnmarkTransfer(orderId: $orderId) {
      ...OfficeOrderFields
    }
  }
  ${ORDER_FIELDS}
`;
