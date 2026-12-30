import { useContext, useEffect } from 'react'
import { Alert } from 'react-native'
import { useTranslation } from 'react-i18next'
import UserContext from '../context/User'
import { getModeItem, setModeItem } from '../mode/storage'
import { useOrderStatusPush } from '../screens/Settings/useOrderStatusPush'

const SHOWN = 'orderStatusReminderShown'

// The switch used to be labelled "promotions": tell once the people who turned it off what they lost
export const useOrderStatusReminder = () => {
  const { t } = useTranslation()
  const { isLoggedIn, profile } = useContext(UserContext)
  const { save } = useOrderStatusPush()
  const turnedOff = isLoggedIn && profile?.isOrderNotification === false

  useEffect(() => {
    if (!turnedOff) return
    getModeItem(SHOWN).then((shown) => {
      if (shown) return
      setModeItem(SHOWN, '1')
      Alert.alert(t('dsOrderStatusOffTitle'), t('dsOrderStatusOffText'), [
        { text: t('dsOrderStatusKeepOff'), style: 'cancel' },
        { text: t('dsOrderStatusTurnOn'), onPress: () => save(true) }
      ])
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per account state, not per render
  }, [turnedOff])
}
