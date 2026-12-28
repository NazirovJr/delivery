import { useCallback, useEffect, useRef, useState } from 'react'
import { scale } from '../../utils/scaling'

const CATEGORY_RAIL_HEIGHT = scale(56)
const VIEWABILITY = { itemVisiblePercentThreshold: 15, minimumViewTime: 80 }

// Keeps the category chips and the scroll position of the list in step
export default function useCategoryScroll(rows) {
  const listRef = useRef(null)
  const pendingRef = useRef(null)
  const [activeCategoryIndex, setActiveCategoryIndex] = useState(0)

  useEffect(() => () => clearTimeout(pendingRef.current), [])

  // FlatList does not allow this handler to change
  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    if (pendingRef.current) return
    const index = viewableItems.find((entry) => entry.item?.categoryIndex != null)?.item.categoryIndex
    if (index != null) setActiveCategoryIndex(index)
  }).current

  const onPressCategory = useCallback((categoryIndex) => {
    const index = rows.findIndex((row) => row.categoryIndex === categoryIndex)
    if (index < 0) return
    clearTimeout(pendingRef.current)
    pendingRef.current = setTimeout(() => {
      pendingRef.current = null
    }, 450)
    setActiveCategoryIndex(categoryIndex)
    listRef.current?.scrollToIndex?.({ animated: true, index, viewOffset: CATEGORY_RAIL_HEIGHT })
  }, [rows])

  const onScrollToIndexFailed = useCallback(({ averageItemLength, index }) => {
    listRef.current?.scrollToOffset({ animated: false, offset: Math.max(0, averageItemLength * index - CATEGORY_RAIL_HEIGHT) })
    requestAnimationFrame(() => {
      listRef.current?.scrollToIndex?.({ animated: true, index, viewOffset: CATEGORY_RAIL_HEIGHT })
    })
  }, [])

  return { listRef, activeCategoryIndex, onPressCategory, onViewableItemsChanged, viewabilityConfig: VIEWABILITY, onScrollToIndexFailed }
}
