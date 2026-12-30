import AsyncStorage from '@react-native-async-storage/async-storage'
import { InMemoryCache, Observable } from '@apollo/client'
import { offsetLimitPagination } from '@apollo/client/utilities'
import { Platform } from 'react-native'
import { createApolloClient, withoutOldMenus } from '@dastras/core'
import { getToken, getRefreshToken, setToken, deleteToken } from '../utils/secureToken'
import { calculateDistance } from '../utils/customFunctions'
import { getValidPublicToken, fetchPublicAccessToken } from '../services/publicAcccessService'
import { getOrCreateNonce } from '../utils/publicAccessToken'
import { invalidateUserSession } from '../utils/session'
import { FlashMessage } from '../ui/FlashMessage/FlashMessage'
import i18n from '../../i18next'
import { dataTimeLink, dataTimes } from './dataTimes'

// A courier may be at the door after days without internet: the order and the menu stay
const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

// Over the size limit the menus seen longest ago are forgotten first
const menuVisitedAt = id => dataTimes.latest([`Restaurant:${id}`]) ?? 0

const PUBLIC_OPERATIONS = new Set(['ForgotPassword', 'ResetPassword'])

const tokens = {
  getAccessToken: getToken,
  getRefreshToken,
  save: ({ accessToken, refreshToken }) => setToken(accessToken, refreshToken),
  clear: deleteToken
}

// Auth failures tied to the *public access token* (bop-auth / MetricsGeneral), not the user's session.
// The backend reports them as a generic message without a session error code.
const isPublicTokenAuthMessage = (message = '') =>
  /unauthorized|unauthenticated|jwt expired|invalid token|forbidden/i.test(message)

const getNextFetchPolicy = (currentFetchPolicy, context) => {
  if (context?.reason === 'variables-changed') {
    return context.initialFetchPolicy
  }

  if (currentFetchPolicy === 'network-only' || currentFetchPolicy === 'cache-and-network') {
    return 'cache-first'
  }

  return currentFetchPolicy
}

const setupApollo = ({
  GRAPHQL_URL,
  WS_GRAPHQL_URL,
  publicAccessRequired = true
}) => {
  const cache = new InMemoryCache({
    typePolicies: {
      Query: {
        fields: {
          _id: {
            keyArgs: ['string']
          },
          orders: offsetLimitPagination()
        }
      },
      Category: {
        fields: {
          foods: {
            merge(_existing, incoming) {
              return incoming
            }
          }
        }
      },
      Food: {
        fields: {
          variations: {
            merge(_existing, incoming) {
              return incoming
            }
          }
        }
      },
      // The backend omits `image` on some legacy order items / restaurants
      // (it returns undefined rather than null). A `read` policy tells Apollo
      // the field is optional, which both silences the "Missing field 'image'"
      // cache warnings and normalizes the absent value to null.
      Item: {
        fields: {
          image: {
            read(existing = null) {
              return existing
            }
          }
        }
      },
      RestaurantDetail: {
        fields: {
          image: {
            read(existing = null) {
              return existing
            }
          },
          logo: {
            read(existing = null) {
              return existing
            }
          }
        }
      },
      RestaurantPreview: {
        fields: {
          distanceWithCurrentLocation: {
            read(_existing, { variables, field, readField }) {
              const restaurantLocation = readField('location')
              const distance = calculateDistance(restaurantLocation?.coordinates[0], restaurantLocation?.coordinates[1], variables.latitude, variables.longitude)
              return distance
            }
          }
        }
      }
    }
  })

  const runtime = createApolloClient({
    httpUri: GRAPHQL_URL,
    wsUri: WS_GRAPHQL_URL,
    tokens,
    cache,
    persist: { storage: AsyncStorage, key: 'apollo-cache:customer', maxAgeMs: CACHE_MAX_AGE_MS, shrink: withoutOldMenus(menuVisitedAt) },
    getLanguage: () => i18n.language || 'ru',
    isAnonymousOperation: operation => PUBLIC_OPERATIONS.has(operation.operationName),
    extraHeaders: async({ operation }) => {
      const headers = { 'user-agent': `Dastras-Customer/${Platform.OS}` }
      if (publicAccessRequired && operation) {
        const publicToken = await getValidPublicToken(GRAPHQL_URL)
        headers['bop-auth'] = publicToken ? `Bearer ${publicToken}` : ''
        headers.nonce = await getOrCreateNonce(GRAPHQL_URL)
      }
      return headers
    },
    onSessionExpired: () => invalidateUserSession({ reason: 'token_expired' }),
    // The user is still logged in: refresh the public token and replay once, so the raw "Unauthorized" never shows.
    onOtherError: ({ graphQLErrors, operation, forward }) => {
      const isPublicTokenError = (graphQLErrors || []).some(e => isPublicTokenAuthMessage(e?.message))
      if (!publicAccessRequired || !isPublicTokenError) return

      if (operation.getContext()?.publicTokenRetried) {
        FlashMessage({ message: i18n.t('sessionRefreshFailed'), duration: 2500 })
        return
      }

      return new Observable(observer => {
        let handle
        fetchPublicAccessToken(GRAPHQL_URL)
          .then(() => {
            operation.setContext(prev => ({ ...prev, publicTokenRetried: true }))
            handle = forward(operation).subscribe({
              next: observer.next.bind(observer),
              error: observer.error.bind(observer),
              complete: observer.complete.bind(observer)
            })
          })
          .catch(refreshError => {
            FlashMessage({ message: i18n.t('sessionRefreshFailed'), duration: 2500 })
            observer.error(refreshError)
          })
        return () => {
          if (handle) handle.unsubscribe()
        }
      })
    },
    defaultOptions: {
      watchQuery: {
        fetchPolicy: 'cache-and-network',
        nextFetchPolicy: getNextFetchPolicy,
        notifyOnNetworkStatusChange: false,
        returnPartialData: true,
        errorPolicy: 'all'
      },
      query: {
        fetchPolicy: 'cache-first',
        errorPolicy: 'all'
      }
    }
  })

  const { client } = runtime
  client.setLink(dataTimeLink.concat(client.link))
  client.onClearStore(async() => dataTimes.clear())
  client.onResetStore(async() => dataTimes.clear())
  client.cacheRestored = runtime.restored
  // Not clearStore: it would erase the saved copy, which only logout should do
  client.dispose = () => runtime.dispose()

  return client
}

export default setupApollo
