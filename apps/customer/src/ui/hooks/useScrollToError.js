import { useRef, useState } from 'react'
import { space } from '../dastras'

// A form with errors next to the fields: `mark` the blocks of the ScrollView, `inputRef` the text fields
export default function useScrollToError() {
  const scrollRef = useRef(null)
  const offsets = useRef({})
  const inputs = useRef({})
  const [form] = useState(() => ({
    scrollRef,
    mark: (key) => (event) => { offsets.current[key] = event.nativeEvent.layout.y },
    inputRef: (key) => (node) => { inputs.current[key] = node },
    scrollToError: (key, inputKey = key) => {
      scrollRef.current?.scrollTo({ y: Math.max((offsets.current[key] || 0) - space[4], 0), animated: true })
      inputs.current[inputKey]?.focus()
    }
  }))
  return form
}
