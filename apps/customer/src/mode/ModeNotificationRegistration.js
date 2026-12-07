import { gql, useMutation } from '@apollo/client'
import Constants from 'expo-constants'
import * as Device from 'expo-device'
import * as Notifications from 'expo-notifications'
import { useContext, useEffect } from 'react'

import { pushToken } from '../apollo/mutations'
import UserContext from '../context/User'

const PUSH_TOKEN = gql`
  ${pushToken}
`

const ModeNotificationRegistration = () => {
  const { profile } = useContext(UserContext)
  const [registerToken] = useMutation(PUSH_TOKEN)

  useEffect(() => {
    if (!profile?._id || !Device.isDevice) return

    let cancelled = false
    const register = async() => {
      try {
        const { status } = await Notifications.getPermissionsAsync()
        if (status !== 'granted') return

        const projectId = Constants.expoConfig?.extra?.eas?.projectId
        if (!projectId) return
        const token = await Notifications.getExpoPushTokenAsync({ projectId })
        if (!cancelled && token?.data) {
          await registerToken({ variables: { token: token.data } })
        }
      } catch (error) {
        console.warn('Notification registration failed:', error?.message || error)
      }
    }

    register().catch(() => {})
    return () => {
      cancelled = true
    }
  }, [profile?._id, registerToken])

  return null
}

export default ModeNotificationRegistration
