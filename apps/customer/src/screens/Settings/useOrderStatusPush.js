import { useCallback, useContext, useEffect, useState } from 'react'
import { AppState, Linking } from 'react-native'
import { gql, useMutation } from '@apollo/client'
import * as Notifications from 'expo-notifications'
import { useTranslation } from 'react-i18next'
import { logger, registerForPush } from '@dastras/core'
import { pushToken, updateNotificationStatus } from '../../apollo/mutations'
import UserContext from '../../context/User'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { errorText } from '../../utils/errorText'

const PUSH_TOKEN = gql`${pushToken}`
const UPDATE = gql`${updateNotificationStatus}`

// "Order status" notifications: on only if both the phone and the account allow them
export const useOrderStatusPush = () => {
  const { t } = useTranslation()
  const { profile } = useContext(UserContext)
  const [allowed, setAllowed] = useState(true)
  const [chosen, setChosen] = useState(null)
  const [busy, setBusy] = useState(false)
  const [saveToken] = useMutation(PUSH_TOKEN)
  const [update] = useMutation(UPDATE)

  const checkAllowed = useCallback(() => {
    Notifications.getPermissionsAsync()
      .then(({ status }) => setAllowed(status === 'granted'))
      .catch(() => logger.warn('Push permission check failed'))
  }, [])

  useEffect(() => {
    checkAllowed()
    const sub = AppState.addEventListener('change', (state) => state === 'active' && checkAllowed())
    return () => sub.remove()
  }, [checkAllowed])

  const enabled = allowed && (chosen ?? profile?.isOrderNotification ?? true)

  const save = async(value) => {
    setBusy(true)
    try {
      if (value) {
        const token = await registerForPush({ askPermission: true, androidChannel: false })
        const { status } = await Notifications.getPermissionsAsync()
        setAllowed(status === 'granted')
        if (status !== 'granted') {
          FlashMessage({ message: t('dsPushAllowInPhone') })
          Linking.openSettings()
          return
        }
        if (token) await saveToken({ variables: { token } })
      }
      await update({ variables: { orderNotification: value, offerNotification: profile?.isOfferNotification ?? true } })
      setChosen(value)
    } catch (error) {
      FlashMessage({ message: errorText(error, t) })
    } finally {
      setBusy(false)
    }
  }

  return { enabled, busy, save }
}
