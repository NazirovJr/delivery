import { useContext, useState } from 'react'
import * as Crypto from 'expo-crypto'
import { useTranslation } from 'react-i18next'
import { logger } from '@dastras/core'
import UserContext from '../context/User'
import { getModeItem, removeModeItem, setModeItem } from '../mode/storage'
import { FlashMessage } from '../ui/FlashMessage/FlashMessage'
import { createOrderKeys, orderFingerprint, sendOnce, singleFlight } from './orderKey'
import useNetworkStatus from './useNetworkStatus'

const keys = createOrderKeys({
  storage: { getItem: getModeItem, setItem: setModeItem, removeItem: removeModeItem },
  uuid: () => Crypto.randomUUID(),
  onError: (error) => logger.warn('Order key storage failed', error)
})

// Shared by food checkout ('food') and errands ('errand')
export default function useOrderSubmit(slot) {
  const { t } = useTranslation()
  const { profile } = useContext(UserContext)
  const { isConnected } = useNetworkStatus()
  const [once] = useState(singleFlight)

  return {
    // null means "not known yet", only a definite false blocks
    isOffline: isConnected === false,
    // onPlaced runs once, for the order the customer should see
    submit(input, send, onPlaced) {
      if (isConnected === false) {
        FlashMessage({ message: t('networkError'), duration: 4000 })
        return Promise.resolve()
      }
      return once(async() => {
        const result = await sendOnce(keys, slot, orderFingerprint(profile?._id, input), send)
        if (result?.data) onPlaced(result.data)
      })
    },
    // Without a server answer the order may or may not exist
    showError(error) {
      const message = error?.graphQLErrors?.[0]?.message
      FlashMessage({ message: message || t('orderConnectionLost'), duration: message ? 4000 : 8000 })
    }
  }
}
