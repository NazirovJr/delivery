// What the errand form keeps on the device; pure, checked by scripts/check-errand-draft.js
const TEXT = ['details', 'where', 'budget', 'comment', 'pickupAddress', 'pickupLandmark', 'recipientName', 'recipientPhone', 'payer', 'runAt']

export const errandDraftKey = (kind) => `errandDraft:${kind}`

export function parseErrandDraft(raw, { now, leadMs }) {
  let saved
  try {
    saved = JSON.parse(raw)
  } catch {
    return null
  }
  if (!saved || typeof saved !== 'object') return null
  const draft = { forOther: saved.forOther === true }
  for (const key of TEXT) {
    if (typeof saved[key] === 'string') draft[key] = saved[key]
  }
  const { latitude, longitude } = saved.pickupPoint || {}
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) draft.pickupPoint = { latitude, longitude }
  const { scheduledFor, sentFor } = saved
  // A time already sent stays while it is ahead: a changed time would make a second order of the retry
  if (scheduledFor > now && (scheduledFor === sentFor || scheduledFor >= now + leadMs)) {
    draft.scheduledFor = scheduledFor
    if (sentFor === scheduledFor) draft.sentFor = sentFor
  }
  return draft
}

// The one line the server takes for the pickup place; the landmark is never the part cut off
export function joinPickup(street, landmark, max = 255) {
  const hint = landmark.trim().slice(0, max)
  const start = street.trim().slice(0, Math.max(max - hint.length - 2, 0))
  return [start, hint].filter(Boolean).join(', ')
}
