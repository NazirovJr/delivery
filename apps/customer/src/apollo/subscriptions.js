export const subscriptionOrder = `subscription SubscriptionOrder($id:String!){
    subscriptionOrder(id:$id){
        _id
        orderStatus
        reason
        reasonCode
        courierSearchLong
        kind errandDetails pickupAddress pickupLocation{coordinates} errandBudget purchaseAmount payer amountToCollect cashDue transferStatus paymentStatus
        recipientName
        recipientPhone
        readyAt
        arrivedAt
        noAnswerAt
        rider{
            _id
            name
            phone
        }
        pendingChange { _id kind text lineTitle lineAmount amount newTotal }
        orderAmount taxationAmount deliveryCharges deliverySubsidy discountAmount
        items{
          _id
          id
          title
          food
          description
          quantity
          specialInstructions
          image
          variation{
            _id
            id
            title
            price
            discounted
          }
          addons{
            _id
            id
            options{
              _id
              id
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
        completionTime
        preparationTime
        scheduledFor
        releasedAt
        eta {
          phase source readyAt baseArrivalAt estimatedArrivalAt
          windowStartAt windowEndAt durationSeconds distanceMeters
          encodedPolyline calculatedAt lastLocationAt version
        }
    }
  }`

export const subscriptionOrderTracking = `subscription SubscriptionOrderTracking($id:String!){
  subscriptionOrderTracking(id:$id){
    orderId
    status
    riderLocation {
      latitude longitude accuracy heading speed recordedAt
    }
    eta {
      phase source readyAt baseArrivalAt estimatedArrivalAt
      windowStartAt windowEndAt durationSeconds distanceMeters
      encodedPolyline calculatedAt lastLocationAt version
    }
  }
}`

export const subscriptionRiderLocation = `subscription SubscriptionRiderLocation($riderId:String!){
    subscriptionRiderLocation(riderId:$riderId) {
      _id
      location {coordinates}
    }
  }`

export const orderStatusChanged = `subscription OrderStatusChanged($userId:String!){
    orderStatusChanged(userId:$userId){
      userId
      origin
      order{
        _id
      orderId
      id
      restaurant{
        _id
        name
        phone
        shopType
        image
        address
        location{coordinates}
      }
      deliveryAddress{
        location{coordinates}
        deliveryAddress
        details
        id
      }
      items{
        _id
        id
        title
        food
        description
        image
        quantity
        variation{
          _id
          id
          title
          price
          discounted
        }
        addons{
          _id
          id
          options{
            _id
            id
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
        phone
      }
      review{
        _id
        rating
      }
      paymentMethod
      paidAmount
      orderAmount
      kind errandDetails pickupAddress pickupLocation{coordinates} errandBudget purchaseAmount payer amountToCollect cashDue transferStatus paymentStatus
      orderStatus
      paymentStatus
      tipping
      taxationAmount
      createdAt
      completionTime
      preparationTime
      orderDate
      expectedTime
      scheduledFor
      releasedAt
      isPickedUp
      recipientName
      recipientPhone
      readyAt
      arrivedAt
      noAnswerAt
      deliveryCharges
      acceptedAt
      pickedAt
      deliveredAt
      cancelledAt
      assignedAt
      instructions
      discountAmount
      }
    }
  }`

export const subscriptionNewMessage = `subscription SubscriptionNewMessage($order:ID!){
  subscriptionNewMessage(order:$order){
    id
    message
    image
    user {
      id
      name
    }
    createdAt
  }
}`
