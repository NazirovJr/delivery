import { callNumber as call } from '@dastras/core'

export const callNumber = phone => call(phone, { noPhone: 'dsNoCourierPhone', failed: 'dsCallFailed' })
