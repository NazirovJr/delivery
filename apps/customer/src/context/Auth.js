import React, { useEffect, useState } from 'react'
import { getToken, getRefreshToken, setToken as persistToken } from '../utils/secureToken'
import { getJwtExpiryTime } from '@dastras/core'
import {
  invalidateUserSession,
  subscribeToSessionInvalidation
} from '../utils/session'

const AuthContext = React.createContext()

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(null)
  const [isAuthLoaded, setIsAuthLoaded] = useState(false)

  const setTokenAsync = async (token, refreshToken) => {
    await persistToken(token, refreshToken)
    setToken(token)
  }

  useEffect(() => {
    let isSubscribed = true
    ;(async() => {
      setToken(null)
      const storedToken = await getToken()

      if (!storedToken) {
        isSubscribed && setToken(null)
        return
      }

      // An expired access token is fine while a refresh token can renew it on the first request.
      if (!((getJwtExpiryTime(storedToken) ?? 0) > Date.now()) && !(await getRefreshToken())) {
        await invalidateUserSession({ reason: 'token_expired' })
        isSubscribed && setToken(null)
        return
      }

      isSubscribed && setToken(storedToken)
    })().finally(() => {
      isSubscribed && setIsAuthLoaded(true)
    })
    return () => {
      isSubscribed = false
    }
  }, [])

  useEffect(() => {
    const unsubscribe = subscribeToSessionInvalidation(() => {
      setToken(null)
    })

    return unsubscribe
  }, [])

  useEffect(() => {
    if (!token) return undefined

    const expiryTime = getJwtExpiryTime(token)
    if (!expiryTime) {
      void invalidateUserSession({ reason: 'invalid_token' })
      return undefined
    }

    const timeoutMs = Math.max(expiryTime - Date.now(), 0)
    const timeoutId = setTimeout(async() => {
      if (await getRefreshToken()) return
      void invalidateUserSession({ reason: 'token_expired' })
    }, timeoutMs)

    return () => clearTimeout(timeoutId)
  }, [token])

  return (
    <AuthContext.Provider value={{ token, isAuthLoaded, setToken, setTokenAsync }}>
      {children}
    </AuthContext.Provider>
  )
}

export const AuthConsumer = AuthContext.Consumer
export default AuthContext
