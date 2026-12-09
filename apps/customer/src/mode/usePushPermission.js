import { gql, useApolloClient } from '@apollo/client'
import { useCallback } from 'react'
import * as Notifications from 'expo-notifications'

import { pushToken } from '../apollo/mutations'
import { getModeItem, setModeItem } from './storage'
import { logger, registerForPush } from '@dastras/core'

const PUSH_TOKEN = gql`
  ${pushToken}
`

// Moments at which the system permission prompt may appear, once each.
export const PUSH_MOMENT = { SIGN_IN: 'signIn', FIRST_ORDER: 'firstOrder' }

const flagKey = moment => `pushAsked.${moment}`

export const usePushPermission = () => {
  const client = useApolloClient()

  return useCallback(async(moment) => {
    try {
      if (await getModeItem(flagKey(moment))) return
      await setModeItem(flagKey(moment), '1')

      const { status, canAskAgain } = await Notifications.getPermissionsAsync()
      if (status !== 'granted' && !canAskAgain) return

      const token = await registerForPush({ askPermission: true, androidChannel: false })
      if (token) await client.mutate({ mutation: PUSH_TOKEN, variables: { token } })
    } catch (error) {
      logger.warn('Push permission request failed')
    }
  }, [client])
}
