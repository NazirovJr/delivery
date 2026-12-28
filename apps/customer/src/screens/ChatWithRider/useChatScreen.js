import { useState, useEffect, useLayoutEffect, useMemo } from 'react'
import { callNumber } from '../../utils/callNumber'
import gql from 'graphql-tag'
import { chat, order as orderQuery } from '../../apollo/queries'
import { subscriptionNewMessage } from '../../apollo/subscriptions'
import { sendChatMessage } from '../../apollo/mutations'
import { useMutation, useQuery } from '@apollo/client'
import { useUserContext } from '../../context/User'
import { useTranslation } from 'react-i18next'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { errorText } from '../../utils/errorText'

const ORDER = gql`${orderQuery}`
const CHAT = gql`${chat}`
const SEND = gql`${sendChatMessage}`
const NEW_MESSAGE = gql`${subscriptionNewMessage}`

// Messages the server has not confirmed yet, by order: leaving the chat must not lose them
const outboxes = new Map()

const toBubble = (message) => ({
  _id: message.id,
  text: message.message || '',
  image: message.image || undefined,
  createdAt: message.createdAt ? new Date(message.createdAt) : new Date(),
  user: { _id: message.user.id, name: message.user.name }
})

const withMessage = (prev, message) =>
  (prev?.chat ?? []).some((m) => m.id === message.id) ? prev : { chat: [message, ...(prev?.chat ?? [])] }

export const useChatScreen = ({ navigation, route }) => {
  const { id: orderId } = route.params
  // Opened from a push: only the order id is known
  const { data: orderData } = useQuery(ORDER, { variables: { id: orderId }, skip: !!route.params.orderNo })
  const order = orderData?.order
  const orderNo = route.params.orderNo ?? order?.orderId
  const total = route.params.total ?? order?.orderAmount
  const riderPhone = route.params.riderPhone ?? order?.rider?.phone

  const { t } = useTranslation()
  const { profile } = useUserContext()
  const [inputMessage, setInputMessage] = useState('')
  const [outbox, setOutbox] = useState(() => outboxes.get(orderId) ?? [])

  const onError = (error) => FlashMessage({ message: errorText(error, t) })
  const { subscribeToMore, updateQuery, data: chatData } = useQuery(CHAT, {
    variables: { order: orderId },
    fetchPolicy: 'network-only',
    onError
  })
  const [send] = useMutation(SEND)

  const messages = useMemo(() => [...outbox, ...(chatData?.chat ?? []).map(toBubble)], [outbox, chatData])

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])

  useEffect(() => subscribeToMore({
    document: NEW_MESSAGE,
    variables: { order: orderId },
    updateQuery: (prev, { subscriptionData }) =>
      subscriptionData.data ? withMessage(prev, subscriptionData.data.subscriptionNewMessage) : prev
  }), [orderId, subscribeToMore])

  const changeOutbox = (change) => {
    const next = change(outboxes.get(orderId) ?? [])
    outboxes.set(orderId, next)
    setOutbox(next)
  }
  const mark = (id, status) => changeOutbox((list) => list.map((m) => (m._id === id ? { ...m, status } : m)))

  const deliver = async (message) => {
    try {
      const { data } = await send({
        variables: {
          orderId,
          messageInput: { message: message.text, user: { id: profile?._id, name: profile?.name } }
        }
      })
      const result = data?.sendChatMessage
      if (!result?.success) {
        mark(message._id, 'failed')
        FlashMessage({ message: result?.message || t('dsErrServer') })
        return
      }
      if (result.data) updateQuery((prev) => withMessage(prev, result.data))
      changeOutbox((list) => list.filter((m) => m._id !== message._id))
    } catch (error) {
      mark(message._id, 'failed')
      onError(error)
    }
  }

  const onSend = () => {
    const text = inputMessage?.trim()
    if (!text) return
    const message = {
      _id: `local-${Date.now()}`,
      text,
      createdAt: new Date(),
      user: { _id: profile?._id, name: profile?.name },
      status: 'sending'
    }
    changeOutbox((list) => [message, ...list])
    setInputMessage('')
    deliver(message)
  }

  const onRetry = (message) => {
    mark(message._id, 'sending')
    deliver(message)
  }

  return {
    messages,
    onSend,
    onRetry,
    onCall: () => callNumber(riderPhone),
    canCall: !!riderPhone,
    inputMessage,
    setInputMessage,
    profile,
    orderNo,
    total
  }
}
