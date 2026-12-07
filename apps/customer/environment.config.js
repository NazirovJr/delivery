const APP_MODES = {
  MULTI: 'MULTI',
  SINGLE: 'SINGLE'
}

// Dastras: every environment talks to our own backend. Set EXPO_PUBLIC_API_URL
// (for example https://api.dastras.tj) in .env or eas.json. Without it, a
// development build uses a backend running on the same computer.
const IS_RELEASE = process.env.NODE_ENV === 'production'
const RAW_API_URL = process.env.EXPO_PUBLIC_API_URL
if (IS_RELEASE && !/^https:\/\//.test(RAW_API_URL || '') && process.env.EXPO_PUBLIC_ALLOW_HTTP_API !== '1') {
  throw new Error('EXPO_PUBLIC_API_URL must be set to an https:// URL in release builds (EXPO_PUBLIC_ALLOW_HTTP_API=1 allows http for a local backend).')
}
const API_URL = (RAW_API_URL || 'http://localhost:8000').replace(/\/+$/, '')
const WS_URL = API_URL.replace(/^http/, 'ws')

const dastrasConfig = {
  GRAPHQL_URL: `${API_URL}/graphql`,
  WS_GRAPHQL_URL: `${WS_URL}/graphql`,
  SERVER_URL: `${API_URL}/graphql`,
  SERVER_REST_URL: `${API_URL}/`,
  CLARITY_ENABLED: false
}

const MULTI_ENV_CONFIG = {
  development: dastrasConfig,
  staging: dastrasConfig,
  production: dastrasConfig
}

// Single-vendor endpoints default to our own API, never a third-party host.
const getSingleVendorConfig = () => {
  const graphqlUrl = process.env.EXPO_PUBLIC_SINGLE_VENDOR_GRAPHQL_URL
  const wsGraphqlUrl = process.env.EXPO_PUBLIC_SINGLE_VENDOR_WS_GRAPHQL_URL
  const serverRestUrl = process.env.EXPO_PUBLIC_SINGLE_VENDOR_REST_URL
  const explicitlyEnabled =
    process.env.EXPO_PUBLIC_SINGLE_VENDOR_ENABLED === 'true'

  if (graphqlUrl && wsGraphqlUrl && serverRestUrl) {
    return {
      GRAPHQL_URL: graphqlUrl,
      WS_GRAPHQL_URL: wsGraphqlUrl,
      SERVER_URL: graphqlUrl,
      SERVER_REST_URL: serverRestUrl,
      CLARITY_ENABLED: false,
      PUBLIC_ACCESS_REQUIRED: true,
      SINGLE_VENDOR_ENABLED: explicitlyEnabled
    }
  }

  return {
    ...dastrasConfig,
    PUBLIC_ACCESS_REQUIRED: true,
    SINGLE_VENDOR_ENABLED: explicitlyEnabled
  }
}

const normalizeEnvironment = (env) => {
  if (env === 'production' || env === 'staging') return env
  return 'development'
}

const getEnvironmentConfig = (env, mode = APP_MODES.MULTI) => {
  const environment = normalizeEnvironment(env)

  if (mode === APP_MODES.SINGLE) {
    return getSingleVendorConfig()
  }

  return {
    ...MULTI_ENV_CONFIG[environment],
    PUBLIC_ACCESS_REQUIRED: true,
    SINGLE_VENDOR_ENABLED: false // Dastras: multi-vendor only
  }
}

module.exports = {
  ENV_CONFIG: MULTI_ENV_CONFIG,
  MULTI_ENV_CONFIG,
  getEnvironmentConfig,
  normalizeEnvironment
}
