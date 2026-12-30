const DEFAULT_TIMEOUT_MS = 10000

const normalizeBaseUrl = (baseUrl) => {
  if (!baseUrl) {
    throw new Error('Server URL is not configured')
  }

  return baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl
}

const buildUrl = (baseUrl, path) => `${normalizeBaseUrl(baseUrl)}/maps${path}`

const toQuery = (params) =>
  Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&')

// Resolves to the parsed body; throws an Error with the message to show
const getJson = async (url, fallbackMessage) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS)
  let response
  let body

  try {
    response = await fetch(url, { signal: controller.signal })
    body = await response.text()
  } catch (error) {
    throw new Error(
      controller.signal.aborted
        ? 'Request timed out'
        : 'Network error - check your connection'
    )
  } finally {
    clearTimeout(timer)
  }

  let data
  try {
    data = JSON.parse(body)
  } catch (error) {
    data = undefined
  }

  if (!response.ok) {
    throw new Error(
      data?.error?.message || 'Network error - check your connection'
    )
  }

  if (data === undefined) {
    throw new Error(fallbackMessage)
  }

  return data
}

export const fetchReverseGeocode = async ({
  baseUrl,
  latitude,
  longitude,
  language = 'en'
}) => {
  const query = toQuery({ latitude, longitude, language })
  const data = await getJson(
    `${buildUrl(baseUrl, '/reverse-geocode')}?${query}`,
    'Unable to fetch address'
  )

  return data.data
}
