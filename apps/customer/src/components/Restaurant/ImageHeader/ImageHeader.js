import React, { memo, useEffect, useRef, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, { Extrapolation, interpolate, interpolateColor, useAnimatedStyle } from 'react-native-reanimated'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { scale } from '../../../utils/scaling'
import { Chip, IconButton, space, useDastras } from '../../../ui/dastras'

const AnimatedText = Animated.createAnimatedComponent(Text)

function ImageHeader({ title, onSearch, scrollY, insetTop, collapseDistance }) {
  const navigation = useNavigation()
  const { c } = useDastras()
  const { t } = useTranslation()

  const containerStyle = useAnimatedStyle(() => ({
    borderBottomColor: interpolateColor(scrollY.value, [0, collapseDistance * 0.3], ['rgba(0,0,0,0)', c.line])
  }))
  const fillStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, collapseDistance * 0.14, collapseDistance * 0.28], [0, 0.82, 1], Extrapolation.CLAMP)
  }))
  const titleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, collapseDistance * 0.35, collapseDistance * 0.8], [0, 0.5, 1], Extrapolation.CLAMP)
  }))

  return (
    <Animated.View style={[styles.container, containerStyle, { height: insetTop + scale(56) }]}>
      <Animated.View pointerEvents='none' style={[StyleSheet.absoluteFill, { backgroundColor: c.surface }, fillStyle]} />
      <View style={[styles.topRow, { paddingTop: insetTop }]}>
        <IconButton icon='chevron-left' label={t('dsBack')} variant='glass' onPress={() => navigation.goBack()} />
        <AnimatedText numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.title, { color: c.ink }, titleStyle]}>{title}</AnimatedText>
        <IconButton icon='search' label={t('dsSearch')} variant='glass' onPress={onSearch} />
      </View>
    </Animated.View>
  )
}

export const CategoryTabsRow = memo(function CategoryTabsRow({ categories, activeCategoryIndex, onPressCategory }) {
  const { c } = useDastras()
  const listRef = useRef(null)
  const layoutsRef = useRef(new Map())
  const contentWidthRef = useRef(0)
  const [listWidth, setListWidth] = useState(0)
  const [layoutVersion, setLayoutVersion] = useState(0)

  useEffect(() => {
    const active = layoutsRef.current.get(activeCategoryIndex)
    if (!active || !listWidth) return
    const maxOffset = Math.max(0, contentWidthRef.current - listWidth)
    const x = Math.min(Math.max(0, active.x + active.width / 2 - listWidth / 2), maxOffset)
    listRef.current?.scrollTo({ animated: true, x, y: 0 })
  }, [activeCategoryIndex, listWidth, layoutVersion])

  if (!categories.length) return null

  return (
    <View
      style={[styles.categories, { backgroundColor: c.surface, borderTopColor: c.line }]}
      onLayout={(event) => setListWidth(event.nativeEvent.layout.width)}
    >
      <ScrollView
        ref={listRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        keyboardShouldPersistTaps='handled'
        onContentSizeChange={(width) => {
          contentWidthRef.current = width
          setLayoutVersion((value) => value + 1)
        }}
      >
        {categories.map((item) => (
          <View
            key={item.key}
            style={styles.chip}
            onLayout={(event) => {
              layoutsRef.current.set(item.categoryIndex, event.nativeEvent.layout)
              setLayoutVersion((value) => value + 1)
            }}
          >
            <Chip label={item.title} selected={item.categoryIndex === activeCategoryIndex} onPress={() => onPressCategory(item.categoryIndex)} />
          </View>
        ))}
      </ScrollView>
    </View>
  )
})

const styles = StyleSheet.create({
  container: { width: '100%', zIndex: 2, borderBottomWidth: StyleSheet.hairlineWidth },
  topRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3] },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontFamily: 'Onest-SemiBold' },
  categories: { minHeight: scale(56), justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth },
  chips: { paddingHorizontal: space[4], gap: space[2], alignItems: 'center' },
  chip: { paddingVertical: 4 }
})

export default memo(ImageHeader)
