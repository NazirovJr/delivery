import React, { useContext, useCallback, useEffect, useMemo, useRef } from 'react'
import { AppState } from 'react-native'
import { useQuery, useSubscription } from '@apollo/client'
import gql from 'graphql-tag'
import { getUsersActiveOrders, getUsersPastOrders } from '../apollo/queries'
import { orderStatusChanged } from '../apollo/subscriptions'
import UserContext from './User'
import { logger, useOnReconnect } from '@dastras/core'

const ACTIVE_ORDERS = gql`
  ${getUsersActiveOrders}
`
const PAST_ORDERS = gql`
  ${getUsersPastOrders}
`
const SUBSCRIPTION_ORDERS = gql`
  ${orderStatusChanged}
`

// Page-based pagination, matching the customer web app (offset stays 0, page
// increments, `limit` items per page).
const PAGE_LIMIT = 10
const ACTIVE_ORDER_STATUSES = new Set(['PENDING', 'ACCEPTED', 'ASSIGNED', 'PICKED', 'ON_ROUTE'])

const OrdersContext = React.createContext()

const dedupeById = (list = []) => {
  const seen = new Set()
  return list.filter((order) => {
    const id = order?._id
    if (!id || seen.has(id)) return false
    seen.add(id)
    return true
  })
}

export const OrdersProvider = ({ children, onOrderDelivered }) => {
  const { profile } = useContext(UserContext)
  // Length of the past list at which the server had nothing more
  const pastEndRef = useRef(null)
  const activeOrdersRef = useRef([])
  const backgroundOrderIdsRef = useRef(new Set())

  function onError(error) {
    logger.error('error context orders', error)
  }

  const {
    loading: loadingActive,
    error: errorActive,
    data: dataActive,
    networkStatus: networkStatusActive,
    refetch: refetchActive
  } = useQuery(ACTIVE_ORDERS, {
    variables: { page: 1, limit: PAGE_LIMIT, offset: 0 },
    // The saved list is shown at once and offline; partial records would break the rows
    fetchPolicy: 'cache-and-network',
    returnPartialData: false,
    notifyOnNetworkStatusChange: true,
    skip: !profile,
    onError
  })

  const {
    loading: loadingPast,
    error: errorPast,
    data: dataPast,
    networkStatus: networkStatusPast,
    fetchMore: fetchMorePast,
    refetch: refetchPast
  } = useQuery(PAST_ORDERS, {
    variables: { page: 1, limit: PAGE_LIMIT, offset: 0 },
    // The saved list is shown at once and offline; partial records would break the rows
    fetchPolicy: 'cache-and-network',
    returnPartialData: false,
    notifyOnNetworkStatusChange: true,
    skip: !profile,
    onError
  })

  const activeOrders = useMemo(
    () => dedupeById(dataActive?.getUsersActiveOrders ?? []).filter(order => ACTIVE_ORDER_STATUSES.has(order?.orderStatus)),
    [dataActive]
  )
  const pastOrders = useMemo(
    () => dedupeById(dataPast?.getUsersPastOrders ?? []).filter(order => !ACTIVE_ORDER_STATUSES.has(order?.orderStatus)),
    [dataPast]
  )
  // Combined list kept for backward compatibility: screens that filter by
  // orderStatus (MyOrders, Profile, OrderDetail) keep working unchanged.
  const orders = useMemo(
    () => [...activeOrders, ...pastOrders],
    [activeOrders, pastOrders]
  )

  useEffect(() => {
    activeOrdersRef.current = activeOrders
  }, [activeOrders])

  // A WebSocket status event can be missed while React Native is suspended in
  // the background. Remember the orders that were active when the app left,
  // then reconcile them from the network on foreground and surface the same
  // review prompt the live subscription would have shown.
  useEffect(() => {
    if (!profile) return undefined

    let appState = AppState.currentState
    let isMounted = true

    const subscription = AppState.addEventListener('change', async nextState => {
      const wasActive = appState === 'active'
      const isReturningToForeground = appState.match(/inactive|background/) && nextState === 'active'

      if (wasActive && nextState.match(/inactive|background/)) {
        backgroundOrderIdsRef.current = new Set(
          activeOrdersRef.current.map(order => String(order?._id)).filter(Boolean)
        )
      }

      appState = nextState
      if (!isReturningToForeground || backgroundOrderIdsRef.current.size === 0) return

      const previouslyActiveIds = backgroundOrderIdsRef.current
      backgroundOrderIdsRef.current = new Set()

      try {
        const [, pastResult] = await Promise.all([
          refetchActive?.(),
          refetchPast?.()
        ])
        if (!isMounted) return

        const deliveredOrder = pastResult?.data?.getUsersPastOrders?.find(order =>
          previouslyActiveIds.has(String(order?._id)) &&
          ['DELIVERED', 'COMPLETED'].includes(order?.orderStatus) &&
          !order?.review
        )

        if (deliveredOrder) onOrderDelivered?.(deliveredOrder)
      } catch (error) {
        logger.error('error reconciling delivered orders on foreground', error)
      }
    })

    return () => {
      isMounted = false
      subscription.remove()
    }
  }, [onOrderDelivered, profile, refetchActive, refetchPast])

  useSubscription(SUBSCRIPTION_ORDERS, {
    variables: { userId: profile?._id },
    skip: !profile,
    onData: ({ data }) => {
      const order = data?.data?.orderStatusChanged?.order
      if (order) {
        refetchActive?.()
        refetchPast?.()
      }
      if (['DELIVERED', 'COMPLETED'].includes(order?.orderStatus) && !order?.review) {
        onOrderDelivered?.(order)
      }
    }
  })

  const reFetchOrders = useCallback(() => {
    pastEndRef.current = null
    return Promise.all([refetchActive?.(), refetchPast?.()]).catch(() => [])
  }, [refetchActive, refetchPast])

  useOnReconnect(() => {
    if (profile) reFetchOrders()
  })

  // Load more past orders: the end of the list calls it. The offset is the length of the list, because any
  // refetch brings the list back to the first page.
  const fetchMoreOrdersFunc = useCallback(() => {
    const have = dataPast?.getUsersPastOrders?.length ?? 0
    if (loadingPast || networkStatusPast === 3 || have < PAGE_LIMIT || pastEndRef.current === have) return

    fetchMorePast({
      variables: { page: Math.floor(have / PAGE_LIMIT) + 1, limit: PAGE_LIMIT, offset: have },
      updateQuery: (prev, { fetchMoreResult }) => {
        const next = fetchMoreResult?.getUsersPastOrders ?? []
        const list = dedupeById([...(prev?.getUsersPastOrders ?? []), ...next])
        if (next.length < PAGE_LIMIT) pastEndRef.current = list.length
        return next.length ? { getUsersPastOrders: list } : prev
      }
    }).catch(onError)
  }, [loadingPast, networkStatusPast, dataPast, fetchMorePast])

  const calledOrders = !!profile
  const value = useMemo(() => ({
    loadingOrders: ((loadingActive && !dataActive) || (loadingPast && !dataPast)) && calledOrders,
    errorOrders: errorActive || errorPast,
    orders,
    reFetchOrders,
    fetchMoreOrdersFunc,
    networkStatusOrders: networkStatusPast,
    activeOrders,
    pastOrders,
    loadingActiveOrders: loadingActive,
    loadingPastOrders: loadingPast,
    errorActiveOrders: errorActive,
    errorPastOrders: errorPast,
    networkStatusActiveOrders: networkStatusActive
  }), [activeOrders, calledOrders, dataActive, dataPast, errorActive, errorPast, fetchMoreOrdersFunc, loadingActive, loadingPast, networkStatusActive, networkStatusPast, orders, pastOrders, reFetchOrders])

  return (
    <OrdersContext.Provider value={value}>
      {children}
    </OrdersContext.Provider>
  )
}

export const OrdersConsumer = OrdersContext.Consumer
export default OrdersContext
