import gql from 'graphql-tag'

export const uploadImageToS3 = `mutation UploadImageToS3($image: String!) {
  uploadImageToS3(image: $image) {
    imageUrl
  }
}`

export const sendChatMessage = `mutation SendChatMessage($orderId: ID!, $messageInput: ChatMessageInput!) {
    sendChatMessage(message: $messageInput, orderId: $orderId) {
      success
      message
      data {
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
  }
  `

export const placeOrder = `
  mutation PlaceOrder($restaurant:String!,$orderInput:[OrderInput!]!,$paymentMethod:String!,$couponCode:String,$tipping:Float!, $taxationAmount: Float!,$address:AddressInput!, $orderDate: String!,$scheduledFor: String,$isPickedUp: Boolean!, $deliveryCharges: Float!, $instructions: String, $idempotencyKey: String, $recipient: RecipientInput){
    placeOrder(restaurant:$restaurant,orderInput: $orderInput,paymentMethod:$paymentMethod,couponCode:$couponCode,tipping:$tipping, taxationAmount: $taxationAmount, address:$address, orderDate: $orderDate,scheduledFor: $scheduledFor,isPickedUp: $isPickedUp, deliveryCharges:$deliveryCharges, instructions: $instructions, idempotencyKey: $idempotencyKey, recipient: $recipient) {
      _id
      orderId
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
        title
        food
        description
        image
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
      kind errandDetails pickupAddress pickupLocation{coordinates} errandBudget purchaseAmount payer amountToCollect
      orderStatus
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
      discountAmount
    }
  }`

export const placeErrand = `
  mutation PlaceErrand($input: ErrandInput!){
    placeErrand(input: $input) {
      _id
      orderId
      restaurant{
        _id
        name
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
        title
        food
        description
        image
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
      kind errandDetails pickupAddress pickupLocation{coordinates} errandBudget purchaseAmount payer amountToCollect
      orderStatus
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
      discountAmount
    }
  }`

export const updateLanguage = `mutation UpdateLanguage($language:String!){
    updateLanguage(language:$language)
  }`

export const countStep = `mutation CountStep($step:String!){
    countStep(step:$step)
  }`

export const pushToken = `mutation PushToken($token:String){
    pushToken(token:$token){
      _id
      notificationToken
    }
  }`

export const forgotPassword = `mutation ForgotPassword($email:String!){
    forgotPassword(email:$email){
      result
    }
  }`

export const resetPassword = `mutation ResetPassword($password:String!,$email:String!,$otp:String!){
    resetPassword(password:$password,email:$email,otp:$otp){
      result
    }
  }`

export const applyCoupon = `mutation Coupon($coupon: String!, $restaurantId: ID!) {
  coupon(coupon: $coupon, restaurantId: $restaurantId) {
    coupon {
      _id
      discount
      enabled
      title
    }
    message
    success
  }
}`

export const deleteAddress = `mutation DeleteAddress($id:ID!){
    deleteAddress(id:$id){
      _id
      addresses{
        _id
        label
        deliveryAddress
        details
        location{coordinates}
      }
    }
  }`

export const deleteBulkAddresses = `mutation DeleteBulkAddresses($ids:[ID!]!){
  deleteBulkAddresses(ids:$ids){
      _id
      addresses{
        _id
        label
        deliveryAddress
        details
        location{coordinates}
      }
    }
  }`

export const createAddress = `mutation CreateAddress($addressInput:AddressInput!){
    createAddress(addressInput:$addressInput){
      _id
      addresses{
        _id
        label
        deliveryAddress
        details
        voiceUrl
        location{coordinates}
        selected
      }
    }
  }`

export const editAddress = `mutation EditAddress($addressInput:AddressInput!){
    editAddress(addressInput:$addressInput){
      _id
      addresses{
        _id
        label
        deliveryAddress
        details
        voiceUrl
        location{coordinates}
        selected
      }
    }
  }`

export const changePassword = `mutation ChangePassword($oldPassword:String!,$newPassword:String!){
    changePassword(oldPassword:$oldPassword,newPassword:$newPassword)
  }`

export const selectAddress = `mutation SelectAddress($id:String!){
    selectAddress(id:$id){
      _id
      addresses{
        _id
        label
        deliveryAddress
        details
        location{coordinates}
        selected
      }
    }
  }`

export const reviewOrder = `mutation ReviewOrder(
    $order:String!,
    $rating:Int!,
    $description:String,
  ){
    reviewOrder(reviewInput:{
      order:$order,
      rating:$rating,
      description:$description,
    }){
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
        details
        id
      }
      items{
        _id
        title
        food
        description
        image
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
      kind errandDetails pickupAddress pickupLocation{coordinates} errandBudget purchaseAmount payer amountToCollect
      orderStatus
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
    }
  }`

export const addFavouriteRestaurant = `mutation AddFavourite($id:String!){
    addFavourite(id:$id){
      _id
      addresses{
        _id
        label
        deliveryAddress
        details
        location{coordinates}
        selected
      }
    }
  }`

export const emailExist = `
  mutation EmailExist($email: String!) {
    emailExist(email: $email)
  }`

export const phoneExist = `
  mutation PhoneExist($phone: String!) {
    phoneExist(phone: $phone)
  }`

export const sendOtpToEmail = `
  mutation SendOtpToEmail($email: String!) {
    sendOtpToEmail(email: $email) {
      result
    }
  }
  `
export const sendOtpToPhoneNumber = `
  mutation SendOtpToPhoneNumber($phone: String!) {
    sendOtpToPhoneNumber(phone: $phone) {
      result
    }
  }
  `
export const Deactivate = `
  mutation deactivated($isActive: Boolean!, $email: String!) {
    Deactivate(isActive: $isActive,email: $email) {
      isActive
    }
  }
  `
export const login = `
  mutation Login($email:String,$password:String,$type:String!,$appleId:String,$appleNonce:String,$idToken:String,$name:String,$notificationToken:String){
    login(email:$email,password:$password,type:$type,appleId:$appleId,appleNonce:$appleNonce,idToken:$idToken,name:$name,notificationToken:$notificationToken){
     userId
     token
     tokenExpiration
     refreshToken
     refreshTokenExpiration
     isActive
     name
     email
     phone
     isNewUser
   }
  }
  `
export const createUser = `
    mutation CreateUser($phone:String,$email:String,$password:String,$name:String,$notificationToken:String,$appleId:String, $emailIsVerified:Boolean, $isPhoneExists:Boolean){
        createUser(userInput:{
            phone:$phone,
            email:$email,
            password:$password,
            name:$name,
            notificationToken:$notificationToken,
            appleId:$appleId,
            emailIsVerified:$emailIsVerified
            isPhoneExists:$isPhoneExists
        }){
            userId
            token
            tokenExpiration
            refreshToken
            refreshTokenExpiration
            name
            email
            phone
        }
      }`

export const updateUser = `
      mutation UpdateUser($name:String!,$phone:String,$phoneIsVerified:Boolean,$emailIsVerified:Boolean){
          updateUser(updateUserInput:{name:$name,phone:$phone,phoneIsVerified:$phoneIsVerified,emailIsVerified:$emailIsVerified}){
            _id
            name
            phone
            phoneIsVerified
            emailIsVerified
          }
        }`

export const updateNotificationStatus = `
          mutation UpdateNotificationStatus($offerNotification:Boolean!,$orderNotification:Boolean!){
            updateNotificationStatus(offerNotification:$offerNotification,orderNotification:$orderNotification){
              _id
              notificationToken
              isOrderNotification
              isOfferNotification
            }
          }`

export const cancelOrder = `
          mutation($abortOrderId: String!){
            abortOrder(id: $abortOrderId) {
              _id
              orderStatus
              reason
              reasonCode
              cancelledAt
            }
          }`

export const answerOrderChange = `
          mutation AnswerOrderChange($id: ID!, $accept: Boolean!){
            answerOrderChange(id: $id, accept: $accept) {
              _id
              orderAmount
              pendingChange { _id }
            }
          }`

export const createActivity = `
   mutation createActivity(
      $groupId: String!
      $module: String!
      $screenPath: String!
      $type: String!
      $details: String!
    ) {
        createActivity(
          groupId:$groupId
          module: $module
          screenPath: $screenPath
          type: $type
          details: $details
      )
    }
`

export const createSupportTicket = gql`
  mutation CreateSupportTicket($ticketInput: SupportTicketInput!) {
    createSupportTicket(ticketInput: $ticketInput) {
      _id
      title
      description
      status
      category
      orderId
      otherDetails
      createdAt
      updatedAt
      user {
        _id
        name
        email
      }
    }
  }
`

export const createTicketMessage = gql`
  mutation CreateMessage($messageInput: MessageInput!) {
    createMessage(messageInput: $messageInput) {
      _id
      content
      senderType
      isRead
      ticket
      createdAt
      updatedAt
    }
  }
`

export const VERIFY_OTP = gql`
 mutation VerifyOtp($otp: String!, $email: String, $phone: String) {
    verifyOtp(otp: $otp, email: $email, phone: $phone) {
        result
        token
        refreshToken
        refreshTokenExpiration
        userId
        name
        isNewUser
    }
}
`

export const rateOrder = `mutation RateOrder($orderId:ID!,$target:String!,$stars:Int!,$comment:String){
  rateOrder(orderId:$orderId,target:$target,stars:$stars,comment:$comment){
    orderId
    canRate
    myRatings{ target stars comment }
    riderRating{ average count }
  }
}`

export const fileComplaint = `mutation FileComplaint($orderId:ID!,$about:String!,$category:String!,$text:String!){
  fileComplaint(orderId:$orderId,about:$about,category:$category,text:$text){
    _id orderId about category text status resolution createdAt closedAt
  }
}`
