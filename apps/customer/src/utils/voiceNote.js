// The voice note "how to find my house" on the address screen. A draft is null (nothing changed),
// {busy} while recording, {uri} not sent yet, {uri, voiceId} sent, or {removed}.

export const MAX_SECONDS = 30

// A note that will be on the address after saving
export const hasNote = (draft, savedUrl) => !!(draft?.voiceId || (savedUrl && !draft?.removed && !draft?.uri))

// Saving now would lose a recording
export const unsent = (draft) => !!(draft?.busy || (draft?.uri && !draft.voiceId))

// The part of AddressInput: nothing keeps the saved note, "" removes it
export const voiceInput = (draft) => {
  if (draft?.voiceId) return { voiceId: draft.voiceId }
  return draft?.removed ? { voiceId: '' } : {}
}

export const savedVoiceUrl = (addresses, id) => (id && addresses?.find((a) => a._id === id)?.voiceUrl) || null

export const clock = (seconds) => `0:${String(Math.min(Math.max(Math.floor(seconds), 0), MAX_SECONDS)).padStart(2, '0')}`
