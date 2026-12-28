import { useContext, useState } from 'react'
import { useMutation } from '@apollo/client'
import gql from 'graphql-tag'
import { StackActions } from '@react-navigation/native'
import { logger } from '@dastras/core'
import { placeOrder } from '../../apollo/mutations'
import OrdersContext from '../../context/Orders'
import UserContext from '../../context/User'
import { PUSH_MOMENT, usePushPermission } from '../../mode/usePushPermission'
import analytics from '../../utils/analytics'
import LiveActivityService from '../../utils/liveActivityService'
import useOrderSubmit from '../../utils/useOrderSubmit'
import { reachStep } from '../../utils/funnel'

const PLACEORDER = gql`
  ${placeOrder}
`
const WRONG_ADDRESS = ["Sorry! we can't deliver to your address.", 'Delivery zone not found']

// Sends a food order once and leaves for its screen. `onRefused` runs when the server answered with a reason.
export default function usePlaceOrder({ navigation, onWrongAddress, onRefused }) {
  const Analytics = analytics()
  const { reFetchOrders } = useContext(OrdersContext)
  const { clearCart, setIsPickup } = useContext(UserContext)
  const askPushPermission = usePushPermission()
  const { isOffline, submit, showError } = useOrderSubmit('food')
  const [sending, setSending] = useState(false)

  const [mutate] = useMutation(PLACEORDER, {
    onError: (error) => {
      const message = error?.graphQLErrors?.[0]?.message
      if (WRONG_ADDRESS.includes(message)) return onWrongAddress()
      // Order errors (closed, out of stock, minimum order, zone) come from the server already translated
      showError(error)
      if (message) onRefused()
    }
  })

  function onPlaced(data) {
    const order = data?.placeOrder
    askPushPermission(PUSH_MOMENT.FIRST_ORDER)
    reFetchOrders()
    reachStep('ordered')
    Analytics.track(Analytics.events.ORDER_PLACED, {
      userId: order.user._id,
      orderId: order.orderId,
      name: order.user.name,
      email: order.user.email,
      restaurantName: order.restaurant.name,
      restaurantAddress: order.restaurant.address,
      orderPaymentMethod: order.paymentMethod,
      orderItems: order.items,
      orderAmount: order.orderAmount,
      orderPaidAmount: order.paidAmount,
      tipping: order.tipping,
      orderStatus: order.orderStatus,
      orderDate: order.orderDate
    })
    if (order._id && !order.isPickedUp) {
      LiveActivityService.initiateForOrder({
        orderId: order._id.toString(),
        displayOrderId: order.orderId.toString()
      }).catch((error) => {
        logger.warn('Live Activity could not be started', error)
      })
    }
    // Pop Cart/Checkout (Main stays mounted) and push OrderDetail with its normal transition: navigation.reset flashed a blank screen
    navigation.dispatch(StackActions.popToTop())
    navigation.navigate('OrderDetail', { _id: order._id, order })
    clearCart()
    setIsPickup(false)
  }

  async function send(variables) {
    setSending(true)
    try {
      await submit(variables, (idempotencyKey) => mutate({ variables: { ...variables, idempotencyKey } }), onPlaced)
    } catch (error) {
      logger.error('Error placing order', error)
    } finally {
      setSending(false)
    }
  }

  return { send, sending, isOffline }
}
