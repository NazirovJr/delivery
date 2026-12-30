import { logger } from '@dastras/core'
import { getModeItem, removeModeItem, setModeItem } from '../mode/storage'
import { errandDraftKey, parseErrandDraft } from './errandDraft'
import { SCHEDULE_MIN_LEAD_MIN } from './schedule'

const warn = (error) => logger.warn('Errand draft storage failed', error)

export const loadErrandDraft = async(kind) => {
  try {
    return parseErrandDraft(await getModeItem(errandDraftKey(kind)), { now: Date.now(), leadMs: SCHEDULE_MIN_LEAD_MIN * 60000 })
  } catch (error) {
    warn(error)
    return null
  }
}

export const saveErrandDraft = (kind, json) => setModeItem(errandDraftKey(kind), json).catch(warn)

export const removeErrandDraft = (kind) => removeModeItem(errandDraftKey(kind)).catch(warn)

export const clearErrandDrafts = () => Promise.all(['SHOPPING', 'PARCEL'].map(removeErrandDraft))
