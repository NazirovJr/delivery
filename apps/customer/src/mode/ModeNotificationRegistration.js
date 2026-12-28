import { gql, useMutation } from '@apollo/client'
import { useContext, useEffect } from 'react'

import { pushToken } from '../apollo/mutations'
import UserContext from '../context/User'
import useLanguageSync from './useLanguageSync'
import { logger, registerForPush } from '@dastras/core'

const PUSH_TOKEN = gql`
  ${pushToken}
`

const ModeNotificationRegistration = () => {
  const { profile } = useContext(UserContext)
  const [registerToken] = useMutation(PUSH_TOKEN)
  useLanguageSync(profile?._id)

  useEffect(() => {
    if (!profile?._id) return

    let cancelled = false
    const register = async() => {
      try {
        const token = await registerForPush({ askPermission: false, androidChannel: false })
        if (!cancelled && token) {
          await registerToken({ variables: { token } })
        }
      } catch (error) {
        logger.warn('Notification registration failed')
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
