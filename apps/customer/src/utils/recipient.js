import { getModeItem, setModeItem } from '../mode/storage'

export const DEFAULT_RECIPIENT_PHONE = '+992 '
const RECIPIENT_KEY = 'lastRecipient'

// Recipient phone: 7-15 digits, a leading + and common separators are allowed.
export const isValidRecipientPhone = (input = '') => {
  const value = (input || '').trim()
  if (!/^\+?[\d\s()-]+$/.test(value)) return false
  const digits = value.replace(/\D/g, '').length
  return digits >= 7 && digits <= 15
}

export const normalizeRecipientPhone = (input = '') => `+${(input || '').replace(/\D/g, '')}`

export const loadLastRecipient = async() => {
  try {
    const raw = await getModeItem(RECIPIENT_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    return parsed?.name && parsed?.phone ? parsed : null
  } catch {
    return null
  }
}

export const saveLastRecipient = (recipient) =>
  setModeItem(RECIPIENT_KEY, JSON.stringify(recipient)).catch(() => {})
