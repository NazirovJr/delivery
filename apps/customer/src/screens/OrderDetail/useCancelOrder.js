import { useState } from 'react'
import { gql, useApolloClient, useMutation } from '@apollo/client'
import { useTranslation } from 'react-i18next'
import { cancelOrder as cancelOrderMutation } from '../../apollo/mutations'
import { order as orderQuery } from '../../apollo/queries'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import errorText from '../../utils/errorText'
import { canCancel, isCancelledOrder, lateCancelKey } from '../../utils/orderCancel'

const CANCEL_ORDER = gql`
  ${cancelOrderMutation}
`
const ORDER = gql`
  ${orderQuery}
`

// `onOrder` gets the order as the server has it after the attempt.
export default function useCancelOrder(id, onOrder) {
  const { t } = useTranslation()
  const client = useApolloClient()
  const [visible, setVisible] = useState(false)
  const [mutate, { loading }] = useMutation(CANCEL_ORDER, { variables: { abortOrderId: id } })

  const cancelOrder = async () => {
    try {
      const { data } = await mutate()
      setVisible(false)
      onOrder(data?.abortOrder)
    } catch (error) {
      setVisible(false)
      // Usually too late: the merchant has just confirmed. Show what the order is now.
      let fresh = null
      try {
        fresh = (await client.query({ query: ORDER, variables: { id }, fetchPolicy: 'network-only' })).data?.order
      } catch {}
      if (fresh) onOrder(fresh)
      const tooLate = fresh && !canCancel(fresh) && !isCancelledOrder(fresh)
      const note = tooLate && lateCancelKey(fresh)
      FlashMessage({ message: note ? t(note) : errorText(error, t) })
    }
  }

  return { visible, toggle: () => setVisible((value) => !value), cancelOrder, loading }
}
