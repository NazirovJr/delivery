import { useEffect, useRef, useState } from 'react'
import { loadErrandDraft, removeErrandDraft, saveErrandDraft } from '../../utils/errandDraftStorage'

// Restores the form once, then keeps every change on the device. Returns a function that drops the draft for good.
export default function useErrandDraft(kind, draft, restore) {
  const [loaded, setLoaded] = useState(false)
  const untouched = useRef(null)
  const restored = useRef(false)
  const dropped = useRef(false)
  const json = JSON.stringify(draft)
  // The run is picked by the app when the quote arrives, so it alone does not make a draft
  const typed = JSON.stringify({ ...draft, runAt: null })

  useEffect(() => {
    loadErrandDraft(kind).then((saved) => {
      if (saved) {
        restored.current = true
        restore(saved)
      }
      setLoaded(true)
    })
  }, [])

  useEffect(() => {
    if (!loaded || dropped.current) return
    // Values filled in by the app itself are not a draft
    if (!restored.current && untouched.current === null) untouched.current = typed
    if (typed === untouched.current) removeErrandDraft(kind)
    else saveErrandDraft(kind, json)
  }, [loaded, json])

  return () => {
    dropped.current = true
    removeErrandDraft(kind)
  }
}
