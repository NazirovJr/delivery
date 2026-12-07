import React, { memo, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import Animated, { Extrapolation, interpolate, interpolateColor, useAnimatedStyle } from 'react-native-reanimated'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import Search from '../../../components/Main/Search/Search'
import ThemeContext from '../../../ui/ThemeContext/ThemeContext'
import { theme } from '../../../utils/themeColors'
import { scale } from '../../../utils/scaling'
import styles from './styles'
import { resolveLogoImage } from '../../../utils/resolveImageUrl'
import { useMultivendorTheme } from '../../../ui/designSystem'
import { Chip, IconButton, space, useDastras } from '../../../ui/dastras'

const AnimatedText = Animated.createAnimatedComponent(Text)

const CATEGORY_RAIL_HEIGHT = scale(56)

function normalizeCategories({ categories = [], topBarData = [], updatedDeals = [] }) {
  if (categories.length > 0) return categories

  const source = Array.isArray(updatedDeals) && updatedDeals.length > 0 ? updatedDeals : topBarData
  return (source ?? []).map((section, index) => ({
    key: `category-${section?.index ?? index}`,
    title: section?.title,
    categoryIndex: section?.index ?? index
  }))
}

function CategoryTabsBase({ categories, activeCategoryIndex, onPressCategory, currentTheme, t }) {
  const { c } = useDastras()
  const categoryListRef = useRef(null)
  const categoryLayoutsRef = useRef(new Map())
  const categoryContentWidthRef = useRef(0)
  const [categoryListWidth, setCategoryListWidth] = useState(0)
  const [layoutVersion, setLayoutVersion] = useState(0)

  useEffect(() => {
    if (!categoryListRef.current || categoryListWidth === 0) return
    const activeLayout = categoryLayoutsRef.current.get(activeCategoryIndex)
    if (!activeLayout) return

    const maxOffset = Math.max(0, categoryContentWidthRef.current - categoryListWidth)
    const centeredOffset = activeLayout.x + activeLayout.width / 2 - categoryListWidth / 2
    const offset = Math.min(Math.max(0, centeredOffset), maxOffset)

    categoryListRef.current.scrollTo({
      animated: true,
      x: offset,
      y: 0
    })
  }, [activeCategoryIndex, categoryListWidth, layoutVersion])

  if (!categories.length) return null

  return (
    <View
      style={[styles(currentTheme).categoriesContainer, { backgroundColor: c.surface, borderTopColor: c.line }]}
      onLayout={(event) => {
        setCategoryListWidth(event.nativeEvent.layout.width)
      }}
    >
      <ScrollView
        ref={categoryListRef}
        horizontal
        inverted={currentTheme.isRTL}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space[4], gap: space[2], alignItems: 'center' }}
        keyboardShouldPersistTaps='handled'
        onContentSizeChange={(width) => {
          categoryContentWidthRef.current = width
          setLayoutVersion((value) => value + 1)
        }}
      >
        {categories.map((item) => {
          const isActive = item.categoryIndex === activeCategoryIndex

          return (
            <View
              key={item.key}
              onLayout={(event) => {
                categoryLayoutsRef.current.set(item.categoryIndex, event.nativeEvent.layout)
                setLayoutVersion((value) => value + 1)
              }}
            >
              <Chip label={t(item.title)} selected={isActive} onPress={() => onPressCategory(item.categoryIndex)} />
            </View>
          )
        })}
      </ScrollView>
    </View>
  )
}

function resolveAboutObject({ aboutObject, restaurant, restaurantId, restaurantName, restaurantImage, minimumOrder, tax }) {
  if (aboutObject) return aboutObject

  return {
    latitude: restaurant ? restaurant.location?.coordinates?.[1] : '',
    longitude: restaurant ? restaurant.location?.coordinates?.[0] : '',
    address: restaurant ? restaurant.address : '',
    restaurantId,
    restaurantName,
    restaurantImage,
    restaurantLogo: resolveLogoImage(restaurant),
    restaurantCuisines: restaurant ? restaurant.cuisines : [],
    restaurantTax: tax,
    restaurantMinOrder: minimumOrder,
    deliveryTime: restaurant ? restaurant.deliveryTime : '...',
    minimumOrder: restaurant ? restaurant.minimumOrder : '...',
    average: restaurant ? restaurant?.reviewData?.ratings : '...',
    total: restaurant ? restaurant?.reviewData?.total : '...',
    reviews: restaurant ? restaurant?.reviewData?.reviews : '...',
    isAvailable: restaurant ? restaurant?.isAvailable : true,
    openingTimes: restaurant ? restaurant?.openingTimes : [],
    phone: restaurant ? restaurant?.phone : '',
    restaurantUrl: restaurant ? restaurant?.restaurantUrl : '',
    IsOpen: true,
    reviewsCount: restaurant ? restaurant?.reviewCount : '...',
    _id: restaurantId
  }
}

function HeaderContent({
  aboutObject,
  categories,
  activeCategoryIndex,
  onPressCategory,
  searchOpen,
  search,
  setSearch,
  searchHandler,
  searchPopupHandler,
  scrollY,
  insetTop,
  collapseDistance,
  displayedDeliveryMinutes,
  showCategories = true
}) {
  const navigation = useNavigation()
  const { c } = useDastras()
  const { t, i18n } = useTranslation()
  const themeContext = useContext(ThemeContext)
  const { tokens } = useMultivendorTheme()
  const currentTheme = useMemo(
    () => ({
      isRTL: i18n.dir() === 'rtl',
      ...theme[themeContext.ThemeValue],
      ...tokens
    }),
    [i18n, themeContext.ThemeValue, tokens]
  )

  const topBarHeight = insetTop + scale(56)
  const headerHeight = topBarHeight + (showCategories && !searchOpen && categories.length > 0 ? CATEGORY_RAIL_HEIGHT : 0)

  const containerAnimatedStyle = useAnimatedStyle(() => ({
    borderBottomColor: searchOpen
      ? c.line
      : interpolateColor(
        scrollY.value,
        [0, collapseDistance * 0.3],
        ['rgba(0,0,0,0)', c.line]
      )
  }))

  const backgroundAnimatedStyle = useAnimatedStyle(() => ({
    backgroundColor: c.surface,
    opacity: searchOpen ? 1 : interpolate(scrollY.value, [0, collapseDistance * 0.14, collapseDistance * 0.28], [0, 0.82, 1], Extrapolation.CLAMP)
  }))

  const titleAnimatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, collapseDistance * 0.35, collapseDistance * 0.8], [0, 0.5, 1], Extrapolation.CLAMP)
  }))

  return (
    <Animated.View style={[styles(currentTheme).container, containerAnimatedStyle, { height: headerHeight }]}>
      <Animated.View pointerEvents='none' style={[styles(currentTheme).backgroundFill, backgroundAnimatedStyle]} />
      <View
        style={[
          styles(currentTheme).topRow,
          searchOpen && styles(currentTheme).topRowSearch,
          { paddingTop: insetTop }
        ]}
      >
        <View
          style={[
            styles(currentTheme).leadingArea,
            searchOpen && styles(currentTheme).leadingAreaSearch
          ]}
        >
          {searchOpen
            ? <IconButton icon='close' label={t('close')} variant='glass' onPress={searchPopupHandler} />
            : <IconButton icon='chevron-left' label={t('dsBack')} variant='glass' onPress={() => navigation.goBack()} />}
        </View>

        <View
          style={[
            styles(currentTheme).centerArea,
            searchOpen && styles(currentTheme).centerAreaSearch
          ]}
        >
          {searchOpen
            ? (
            <Search setSearch={setSearch} search={search} newheaderColor={currentTheme.backgroundColor} cartContainer={currentTheme.gray500} placeHolder={t('searchItems')} />
              )
            : (
            <AnimatedText numberOfLines={1} style={[styles(currentTheme).headerTitle, { color: c.ink, fontFamily: 'Onest-SemiBold' }, titleAnimatedStyle]}>
              {aboutObject?.restaurantName}
            </AnimatedText>
              )}
        </View>

        <View
          style={[
            styles(currentTheme).trailingArea,
            searchOpen && styles(currentTheme).trailingAreaHidden
          ]}
          pointerEvents={searchOpen ? 'none' : 'auto'}
        >
          <IconButton icon='search' label={t('dsSearch')} variant='glass' onPress={searchHandler} />
        </View>
      </View>

      {showCategories && !searchOpen && <CategoryTabsBase categories={categories} activeCategoryIndex={activeCategoryIndex} onPressCategory={onPressCategory} currentTheme={currentTheme} t={t} />}
    </Animated.View>
  )
}

function ImageHeader(props) {
  const resolvedAboutObject = resolveAboutObject(props)
  const resolvedCategories = normalizeCategories(props)
  const collapseDistance = props.collapseDistance ?? 0
  const scrollY = props.scrollY ?? { value: 0 }
  const insetTop = props.insetTop ?? props.topInset ?? 0
  const displayedDeliveryMinutes = props.displayedDeliveryMinutes ?? resolvedAboutObject.deliveryTime ?? '...'

  if (props.loading || props.topBarData || props.updatedDeals) {
    return (
      <HeaderContent
        aboutObject={resolvedAboutObject}
        categories={resolvedCategories}
        activeCategoryIndex={props.activeCategoryIndex ?? 0}
        onPressCategory={props.onPressCategory ?? (() => {})}
        searchOpen={props.searchOpen ?? false}
        search={props.search ?? ''}
        setSearch={props.setSearch ?? (() => {})}
        searchHandler={props.searchHandler ?? (() => {})}
        searchPopupHandler={props.searchPopupHandler ?? (() => {})}
        scrollY={props.translationY ?? scrollY}
        insetTop={insetTop}
        collapseDistance={collapseDistance}
        displayedDeliveryMinutes={displayedDeliveryMinutes}
        showCategories={props.showCategories ?? true}
      />
    )
  }

  return (
    <HeaderContent
      aboutObject={resolvedAboutObject}
      categories={resolvedCategories}
      activeCategoryIndex={props.activeCategoryIndex ?? 0}
      onPressCategory={props.onPressCategory ?? (() => {})}
      searchOpen={props.searchOpen ?? false}
      search={props.search ?? ''}
      setSearch={props.setSearch ?? (() => {})}
      searchHandler={props.searchHandler ?? (() => {})}
      searchPopupHandler={props.searchPopupHandler ?? (() => {})}
      scrollY={scrollY}
      insetTop={insetTop}
      collapseDistance={collapseDistance}
      displayedDeliveryMinutes={displayedDeliveryMinutes}
      showCategories={props.showCategories ?? true}
    />
  )
}

export const CategoryTabsRow = memo(function CategoryTabsRow({ categories, activeCategoryIndex, onPressCategory }) {
  const { t, i18n } = useTranslation()
  const themeContext = useContext(ThemeContext)
  const { tokens } = useMultivendorTheme()
  const currentTheme = useMemo(
    () => ({
      isRTL: i18n.dir() === 'rtl',
      ...theme[themeContext.ThemeValue],
      ...tokens
    }),
    [i18n, themeContext.ThemeValue, tokens]
  )

  return <CategoryTabsBase categories={categories} activeCategoryIndex={activeCategoryIndex} onPressCategory={onPressCategory} currentTheme={currentTheme} t={t} />
})

export default memo(ImageHeader)
