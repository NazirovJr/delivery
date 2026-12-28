import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native'
import React, { useState, useContext, useEffect, useRef, useMemo, useCallback, useDeferredValue } from 'react'
import { View, Alert, StatusBar, Platform, Dimensions, FlatList, StyleSheet } from 'react-native'
import Animated, { useSharedValue, useAnimatedScrollHandler } from 'react-native-reanimated'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { gql, useApolloClient, useQuery } from '@apollo/client'
import { useTranslation } from 'react-i18next'
import ImageHeader, { CategoryTabsRow } from '../../components/Restaurant/ImageHeader'
import RestaurantHero from '../../components/Restaurant/RestaurantHero'
import TextError from '../../components/Text/TextError/TextError'
import ErrorView from '../../components/ErrorView/ErrorView'
import OfflineNote from '../../components/OfflineNote/OfflineNote'
import errorText from '../../utils/errorText'
import { useIsOnline } from '@dastras/core'
import ConfigurationContext from '../../context/Configuration'
import UserContext from '../../context/User'
import { useRestaurant } from '../../ui/hooks'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import { scale } from '../../utils/scaling'
import { theme } from '../../utils/themeColors'
import styles from './styles'
import analytics from '../../utils/analytics'
import { popularItems, food } from '../../apollo/queries'
import { IMAGE_LINK } from '../../utils/constants'
import { escapeRegExp } from '../../utils/regex'
import { isOpen } from '../../utils/customFunctions'
import { resolveRestaurantImage as resolveResolvedRestaurantImage } from '../../utils/resolveImageUrl'
import OutOfStockModal from '../../components/OutOfStockModal/OutOfStockModal'
import { SkeletonBlock, useMultivendorTheme } from '../../ui/designSystem'
import { AppBar, CartBar, DText, ProductCard, StatusPill, space, useDastras, stepperLabels } from '../../ui/dastras'
import { populateCart } from '../../utils/populateCart'

const { height } = Dimensions.get('screen')

const AnimatedFlatList = Animated.createAnimatedComponent(FlatList)
const HERO_FADE_DISTANCE = height * 0.32
const CATEGORY_RAIL_HEIGHT = scale(56)
const LIST_BOTTOM_PADDING = scale(120)
const POPULAR_ROW_LIMIT = 4

function resolveRestaurantImage(restaurant = {}, propsData = {}) {
  return resolveResolvedRestaurantImage({
    imageWebp: propsData?.imageWebp || restaurant?.imageWebp,
    image: propsData?.image || propsData?.restaurantImage || restaurant?.image || restaurant?.restaurantImage,
    logoWebp: propsData?.logoWebp || restaurant?.logoWebp,
    logo: propsData?.logo || restaurant?.logo,
    imageAvif: propsData?.imageAvif || restaurant?.imageAvif,
    logoAvif: propsData?.logoAvif || restaurant?.logoAvif
  }) || IMAGE_LINK
}

const POPULAR_ITEMS = gql`
  ${popularItems}
`
const FOOD = gql`
  ${food}
`

function Restaurant(props) {
  const { _id: restaurantId } = props.route.params
  const Analytics = analytics()
  const { t, i18n } = useTranslation()
  const insets = useSafeAreaInsets()
  const online = useIsOnline()
  // Offline the note above the photo takes the status bar space
  const headerInset = online ? insets.top : 0
  const scrollRef = useRef(null)
  const pendingCategoryRef = useRef(null)
  const pendingCategoryTimerRef = useRef(null)
  const viewabilityConfigRef = useRef({
    itemVisiblePercentThreshold: 15,
    minimumViewTime: 80
  })
  const navigation = useNavigation()
  const route = useRoute()
  const propsData = route.params
  const scrollY = useSharedValue(0)
  const themeContext = useContext(ThemeContext)
  const { c } = useDastras()
  const { tokens } = useMultivendorTheme()
  const currentTheme = useMemo(
    () => ({
      isRTL: i18n.dir() === 'rtl',
      ...theme[themeContext.ThemeValue],
      ...tokens
    }),
    [i18n, themeContext.ThemeValue, tokens]
  )
  const configuration = useContext(ConfigurationContext)
  const [activeCategoryIndex, setActiveCategoryIndex] = useState(0)
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [outOfStockVisible, setOutOfStockVisible] = useState(false)
  const deferredSearch = useDeferredValue(search)
  const { restaurant: restaurantCart, cart, setCartRestaurant, cartCount, addCartItem, addQuantity, clearCart, checkItemCart } = useContext(UserContext)
  const { data, refetch, networkStatus, loading, error } = useRestaurant(propsData._id)
  const client = useApolloClient()
  const { data: popularItemsData } = useQuery(POPULAR_ITEMS, {
    variables: { restaurantId }
  })

  const openSearch = useCallback(() => {
    setSearchOpen(true)
  }, [])

  const closeSearch = useCallback(() => {
    setSearchOpen(false)
    setSearch('')
  }, [])

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'android') {
        StatusBar.setBackgroundColor(currentTheme.menuBar)
      }
      StatusBar.setBarStyle(themeContext.ThemeValue === 'Dark' ? 'light-content' : 'dark-content')
    }, [currentTheme.menuBar, themeContext.ThemeValue])
  )

  useEffect(() => {
    async function track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_RESTAURANTS)
    }
    track()
  }, [Analytics])

  useEffect(
    () => () => {
      if (pendingCategoryTimerRef.current) {
        clearTimeout(pendingCategoryTimerRef.current)
      }
    },
    []
  )

  const restaurant = data?.restaurant

  const scrollHandler = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y
  })

  const dataList = useMemo(() => {
    const popularRows = popularItemsData?.popularItems ?? []
    return popularRows.map((item) => client.readFragment({ id: `Food:${item?.id}`, fragment: FOOD })).filter(Boolean)
  }, [client, popularItemsData])

  const allDeals = useMemo(() => restaurant?.categories?.filter((category) => category?.foods?.length) ?? [], [restaurant])

  const deals = useMemo(
    () =>
      allDeals.map((category, index) => ({
        ...category,
        data: category.foods,
        index: dataList.length > 0 ? index + 1 : index
      })),
    [allDeals, dataList.length]
  )

  const updatedDeals = useMemo(() => {
    if (dataList.length > 0) {
      return [
        {
          title: 'Popular',
          id: `popular-${restaurantId}`,
          data: dataList.slice(0, POPULAR_ROW_LIMIT),
          index: 0
        },
        ...deals
      ]
    }

    return deals
  }, [dataList, deals, restaurantId])

  const categories = useMemo(
    () =>
      updatedDeals.map((section) => ({
        key: `category-${section.index}`,
        title: section.title,
        categoryIndex: section.index
      })),
    [updatedDeals]
  )

  useEffect(() => {
    if (categories.length === 0) return

    setActiveCategoryIndex((currentValue) => {
      const hasExistingCategory = categories.some((item) => item.categoryIndex === currentValue)
      return hasExistingCategory ? currentValue : categories[0].categoryIndex
    })
  }, [categories])

  const onViewableItemsChanged = useCallback(({ viewableItems }) => {
    if (pendingCategoryRef.current != null || categories.length === 0) return

    const nextVisibleItem = viewableItems.find((viewableItem) => {
      const row = viewableItem?.item
      if (!row || row.categoryIndex == null) return false

      return row.type === 'section-anchor' ||
        row.type === 'section-title' ||
        row.type === 'popular-grid' ||
        row.type === 'food-item'
    })

    const nextCategoryIndex = nextVisibleItem?.item?.categoryIndex

    if (nextCategoryIndex == null) return

    setActiveCategoryIndex((currentValue) => (
      currentValue === nextCategoryIndex ? currentValue : nextCategoryIndex
    ))
  }, [categories])

  const displayedDeliveryMinutes = useMemo(
    () => restaurant?.estimatedDeliveryMinutes ?? restaurant?.deliveryTime ?? '...',
    [restaurant]
  )

  const aboutObject = useMemo(
    () => ({
      latitude: restaurant ? restaurant.location.coordinates[1] : '',
      longitude: restaurant ? restaurant.location.coordinates[0] : '',
      address: restaurant ? restaurant.address : '',
      restaurantId: propsData?._id,
      restaurantName: propsData?.name ?? restaurant?.name,
      restaurantImage: resolveRestaurantImage(restaurant, propsData),
      restaurantLogo: restaurant?.logo ?? propsData?.logo ?? '',
      restaurantCuisines: restaurant?.cuisines ?? [],
      restaurantTax: propsData?.tax ?? restaurant?.tax,
      restaurantMinOrder: propsData?.minimumOrder ?? restaurant?.minimumOrder,
      deliveryTime: restaurant?.deliveryTime ?? '...',
      minimumOrder: restaurant?.minimumOrder ?? '...',
      average: restaurant?.reviewData?.ratings ?? '...',
      total: restaurant?.reviewData?.total ?? '...',
      reviews: restaurant?.reviewData?.reviews ?? '...',
      isAvailable: restaurant?.isAvailable ?? true,
      openingTimes: restaurant?.openingTimes ?? [],
      phone: restaurant?.phone ?? '',
      restaurantUrl: restaurant?.restaurantUrl ?? '',
      IsOpen: isOpen(restaurant ?? ''),
      reviewsCount: restaurant?.reviewCount ?? '...',
      _id: propsData?._id
    }),
    [propsData, restaurant]
  )

  const searchResults = useMemo(() => {
    const sourceRows = []
    deals.forEach((category) => {
      category.data.forEach((item) => {
        sourceRows.push(item)
      })
    })

    if (!deferredSearch.trim()) return sourceRows

    const regex = new RegExp(escapeRegExp(deferredSearch.trim()), 'i')
    return sourceRows.filter((item) => regex.test(item?.title ?? '') || regex.test(item?.description ?? ''))
  }, [deals, deferredSearch])

  const flatRows = useMemo(() => {
    const rows = [{ key: 'hero', type: 'hero' }, { key: 'category-tabs', type: 'category-tabs' }]

    updatedDeals.forEach((section) => {
      rows.push({
        key: `anchor-${section.index}`,
        type: 'section-anchor',
        title: section.title,
        categoryIndex: section.index
      })

      if (section.title === 'Popular') {
        if (section.data?.length) {
          rows.push({
            key: `popular-grid-${section.index}`,
            type: 'popular-grid',
            title: section.title,
            categoryIndex: section.index,
            items: section.data
          })
        }
        return
      }

      rows.push({
        key: `section-title-${section.index}`,
        type: 'section-title',
        title: section.title,
        categoryIndex: section.index
      })

      section.data.forEach((item, itemIndex) => {
        rows.push({
          key: `food-${section.index}-${item?._id || item?.id || itemIndex}`,
          type: 'food-item',
          categoryIndex: section.index,
          item
        })
      })
    })

    return rows
  }, [categories.length, updatedDeals])

  const categoryToRowIndexMap = useMemo(() => {
    const indexMap = new Map()

    flatRows.forEach((row, index) => {
      if (row.categoryIndex != null && row.type !== 'hero' && row.type !== 'category-tabs' && row.type !== 'section-anchor' && !indexMap.has(row.categoryIndex)) {
        indexMap.set(row.categoryIndex, index)
      }
    })

    return indexMap
  }, [flatRows])

  const onPressItem = useCallback(
    async(foodItem) => {
      if (!restaurant?.isAvailable || !isOpen(restaurant)) {
        Alert.alert(
          '',
          t('restaurantClosed'),
          [
            {
              text: t('okText')
            }
          ],
          { cancelable: false }
        )
        return
      }

      if (!restaurantCart || foodItem.restaurant === restaurantCart) {
        await addToCart(foodItem, foodItem.restaurant !== restaurantCart)
      } else {
        Alert.alert(
          '',
          t('clearCartText'),
          [
            {
              text: t('Cancel'),
              onPress: () => {},
              style: 'cancel'
            },
            {
              text: t('okText'),
              onPress: async() => {
                await addToCart(foodItem, true)
              }
            }
          ],
          { cancelable: false }
        )
      }
    },
    [navigation, restaurant, restaurantCart, t]
  )

  const addToCart = useCallback(
    async(foodItem, clearFlag) => {
      if (foodItem.variations.length === 1 && foodItem.variations[0].addons.length === 0) {
        await setCartRestaurant(foodItem.restaurant)
        const result = checkItemCart(foodItem._id)
        if (result.exist) await addQuantity(result.key)
        else await addCartItem(foodItem._id, foodItem.variations[0]._id, 1, [], clearFlag)
        return
      }

      if (clearFlag) await clearCart()

      navigation.navigate('ItemDetail', {
        food: foodItem,
        addons: restaurant.addons,
        options: restaurant.options,
        restaurant: restaurant._id
      })
    },
    [addCartItem, addQuantity, clearCart, checkItemCart, navigation, restaurant, setCartRestaurant]
  )

  const cartTotal = useMemo(
    () => populateCart(restaurant, cart).reduce((sum, item) => sum + Number(item.price) * item.quantity, 0),
    [cart, restaurant]
  )

  const tagCart = useCallback((itemId) => (checkItemCart ? checkItemCart(itemId).quantity : 0), [checkItemCart])

  const handleScrollToIndexFailed = useCallback(
    ({ averageItemLength, index }) => {
      scrollRef.current?.scrollToOffset({
        animated: false,
        offset: Math.max(0, averageItemLength * index - CATEGORY_RAIL_HEIGHT)
      })

      requestAnimationFrame(() => {
        scrollRef.current?.scrollToIndex?.({
          animated: true,
          index,
          viewOffset: CATEGORY_RAIL_HEIGHT
        })
      })
    },
    []
  )

  const handleCategoryPress = useCallback(
    (categoryIndex) => {
      const targetRowIndex = categoryToRowIndexMap.get(categoryIndex)
      if (targetRowIndex == null) return

      pendingCategoryRef.current = categoryIndex
      if (pendingCategoryTimerRef.current) {
        clearTimeout(pendingCategoryTimerRef.current)
      }
      pendingCategoryTimerRef.current = setTimeout(() => {
        pendingCategoryRef.current = null
        pendingCategoryTimerRef.current = null
      }, 450)

      setActiveCategoryIndex((currentValue) => (currentValue === categoryIndex ? currentValue : categoryIndex))
      scrollRef.current?.scrollToIndex?.({
        animated: true,
        index: targetRowIndex,
        viewOffset: CATEGORY_RAIL_HEIGHT
      })
    },
    [categoryToRowIndexMap]
  )

  const renderFoodPress = useCallback(
    (item) => {
      if (item?.isOutOfStock) {
        setOutOfStockVisible(true)
        return
      }

      onPressItem({
        ...item,
        restaurant: restaurant?._id,
        restaurantName: restaurant?.name
      })
    },
    [onPressItem, restaurant]
  )

  const renderListItem = useCallback(
    ({ item, index }) => {
      return (
        <RestaurantRow
          row={item}
          index={index}
          aboutObject={aboutObject}
          categories={categories}
          activeCategoryIndex={activeCategoryIndex}
          onPressCategory={handleCategoryPress}
          displayedDeliveryMinutes={displayedDeliveryMinutes}
          scrollY={scrollY}
          currentTheme={currentTheme}
          restaurant={restaurant}
          tagCart={tagCart}
          onFoodPress={renderFoodPress}
          configuration={configuration}
        />
      )
    },
    [aboutObject, activeCategoryIndex, categories, configuration, currentTheme, displayedDeliveryMinutes, handleCategoryPress, renderFoodPress, restaurant, scrollY, tagCart]
  )

  const renderSearchItem = useCallback(
    ({ item }) => <FoodRow item={item} onPressItem={renderFoodPress} tagCart={tagCart} />,
    [renderFoodPress, tagCart]
  )

  if (loading && !restaurant) {
    return (
      <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles(currentTheme).flex, { backgroundColor: c.surface }]}>
        <View style={styles(currentTheme).flex}>
          <ImageHeader
            aboutObject={{
              restaurantId: propsData?._id,
              restaurantName: propsData?.name,
              restaurantImage: resolveRestaurantImage(restaurant, propsData),
              restaurantLogo: '',
              restaurantCuisines: [],
              openingTimes: [],
              IsOpen: true
            }}
            categories={[]}
            activeCategoryIndex={0}
            onPressCategory={() => {}}
            searchOpen={false}
            search=''
            setSearch={() => {}}
            searchHandler={() => {}}
            searchPopupHandler={() => {}}
            scrollY={scrollY}
            insetTop={headerInset}
            collapseDistance={HERO_FADE_DISTANCE}
            displayedDeliveryMinutes='...'
            showCategories={false}
          />

          <View style={[styles(currentTheme).flex, { paddingHorizontal: scale(12), paddingTop: scale(12), gap: scale(12) }]}>
            <View style={{ flexDirection: 'row', gap: scale(8), overflow: 'hidden' }}>
              {[0, 1, 2, 3].map((item) => (
                <SkeletonBlock key={item} width={scale(82)} height={scale(34)} borderRadius={scale(17)} />
              ))}
            </View>
            {[0, 1, 2, 3].map((item) => (
              <View key={item} style={{ minHeight: scale(106), flexDirection: currentTheme.isRTL ? 'row-reverse' : 'row', gap: scale(12), paddingVertical: scale(10), borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: currentTheme.colors.borderSubtle }}>
                <View style={{ flex: 1, gap: scale(9), paddingTop: scale(4) }}>
                  <SkeletonBlock width='65%' height={scale(17)} borderRadius={scale(6)} />
                  <SkeletonBlock width='92%' height={scale(12)} borderRadius={scale(6)} />
                  <SkeletonBlock width='32%' height={scale(14)} borderRadius={scale(6)} />
                </View>
                <SkeletonBlock width={scale(96)} height={scale(86)} borderRadius={scale(12)} />
              </View>
            ))}
          </View>
        </View>
      </SafeAreaView>
    )
  }

  if (error && !restaurant) {
    return (
      <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>
        <AppBar title={propsData?.name ?? ''} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
        <ErrorView refetchFunctions={[refetch]} errorMessage={online ? errorText(error, t) : undefined} />
      </View>
    )
  }

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles(currentTheme).flex, { backgroundColor: c.surface }]}>
      <View style={styles(currentTheme).flex}>
        <OfflineNote keys={[`Restaurant:${restaurantId}`]} style={{ paddingTop: insets.top + space[2] }} />
        {searchOpen
          ? (
          <View style={styles(currentTheme).flex}>
            <ImageHeader
              aboutObject={aboutObject}
              categories={categories}
              activeCategoryIndex={activeCategoryIndex}
              onPressCategory={handleCategoryPress}
              searchOpen={searchOpen}
              search={search}
              setSearch={setSearch}
              searchHandler={openSearch}
              searchPopupHandler={closeSearch}
              scrollY={scrollY}
              insetTop={headerInset}
              collapseDistance={HERO_FADE_DISTANCE}
              displayedDeliveryMinutes={displayedDeliveryMinutes}
              showCategories={false}
            />

            <FlatList
              style={styles(currentTheme).flex}
              data={searchResults}
              renderItem={renderSearchItem}
              keyExtractor={(item, index) => String(item?._id || item?.id || index)}
              keyboardShouldPersistTaps='handled'
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingTop: scale(8), paddingBottom: LIST_BOTTOM_PADDING }}
              ListEmptyComponent={
                <View style={{ paddingTop: scale(24), alignItems: 'center', justifyContent: 'center' }}>
                  <TextError text={t('noItemsExists')} />
                </View>
              }
            />
          </View>
            )
          : (
          <>
            <ImageHeader
              aboutObject={aboutObject}
              categories={categories}
              activeCategoryIndex={activeCategoryIndex}
              onPressCategory={handleCategoryPress}
              searchOpen={false}
              search={search}
              setSearch={setSearch}
              searchHandler={openSearch}
              searchPopupHandler={closeSearch}
              scrollY={scrollY}
              insetTop={headerInset}
              collapseDistance={HERO_FADE_DISTANCE}
              displayedDeliveryMinutes={displayedDeliveryMinutes}
              showCategories={false}
            />
            <AnimatedFlatList
              style={styles(currentTheme).flex}
              ref={scrollRef}
              data={flatRows}
              renderItem={renderListItem}
              keyExtractor={(item) => item.key}
              extraData={activeCategoryIndex}
              stickyHeaderIndices={[1]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps='handled'
              refreshing={networkStatus === 4}
              onRefresh={() => networkStatus >= 7 && refetch()}
              onScroll={scrollHandler}
              scrollEventThrottle={16}
              onViewableItemsChanged={onViewableItemsChanged}
              viewabilityConfig={viewabilityConfigRef.current}
              onScrollToIndexFailed={handleScrollToIndexFailed}
              contentContainerStyle={{ paddingBottom: LIST_BOTTOM_PADDING }}
              initialNumToRender={8}
              maxToRenderPerBatch={6}
              updateCellsBatchingPeriod={16}
              windowSize={7}
            />
          </>
            )}

        {cartCount > 0 && restaurantCart === restaurant?._id && (
          <View pointerEvents='box-none' style={[dsStyles.cartBar, { bottom: Math.max(insets.bottom, space[4]) }]}>
            <CartBar
              count={cartCount}
              total={cartTotal}
              eta={`${displayedDeliveryMinutes} ${t('dsMin')}`}
              label={t('dsCart')}
              onPress={() => navigation.navigate('Cart')}
            />
          </View>
        )}
        <OutOfStockModal
          visible={outOfStockVisible}
          onClose={() => setOutOfStockVisible(false)}
        />
      </View>
    </SafeAreaView>
  )
}

const SectionTitleRow = React.memo(function SectionTitleRow({ title }) {
  const { t } = useTranslation()
  return (
    <View style={dsStyles.sectionTitle}>
      <DText variant='h2'>{t(title)}</DText>
    </View>
  )
})

const RestaurantRow = React.memo(
  function RestaurantRow({ row, aboutObject, categories, activeCategoryIndex, onPressCategory, displayedDeliveryMinutes, scrollY, currentTheme, restaurant, tagCart, onFoodPress, configuration }) {
    switch (row.type) {
      case 'hero':
        return <RestaurantHero aboutObject={aboutObject} displayedDeliveryMinutes={displayedDeliveryMinutes} scrollY={scrollY} fadeDistance={HERO_FADE_DISTANCE} />
      case 'category-tabs':
        return <CategoryTabsRow categories={categories} activeCategoryIndex={activeCategoryIndex} onPressCategory={onPressCategory} />
      case 'section-anchor':
        return <View style={{ height: 1, opacity: 0 }} />
      case 'popular-grid':
        return <PopularGridRow items={row.items} onPressItem={onFoodPress} tagCart={tagCart} title={row.title} />
      case 'section-title':
        return <SectionTitleRow title={row.title} />
      case 'food-item':
        return <FoodRow item={row.item} onPressItem={onFoodPress} tagCart={tagCart} />
      default:
        return null
    }
  },
  (prevProps, nextProps) => {
    if (prevProps.row !== nextProps.row) return false
    if (prevProps.currentTheme !== nextProps.currentTheme) return false
    if (prevProps.restaurant !== nextProps.restaurant) return false
    if (prevProps.tagCart !== nextProps.tagCart) return false
    if (prevProps.onFoodPress !== nextProps.onFoodPress) return false
    if (prevProps.configuration !== nextProps.configuration) return false
    if (prevProps.row.type === 'hero') {
      return prevProps.aboutObject === nextProps.aboutObject && prevProps.displayedDeliveryMinutes === nextProps.displayedDeliveryMinutes && prevProps.scrollY === nextProps.scrollY
    }
    if (prevProps.row.type === 'category-tabs') {
      return prevProps.categories === nextProps.categories && prevProps.activeCategoryIndex === nextProps.activeCategoryIndex && prevProps.onPressCategory === nextProps.onPressCategory
    }
    return true
  }
)

function foodCardProps(item, tagCart, t) {
  const variation = item?.variations?.[0]
  const qty = tagCart(item?._id)
  return {
    title: item?.title,
    price: Number(variation?.price ?? 0),
    oldPrice: variation?.discounted > 0 ? Number(variation.price) + Number(variation.discounted) : null,
    image: item?.image && item.image.trim() !== '' ? item.image : null,
    badge: qty > 0 ? <StatusPill tone='blue' label={String(qty)} /> : null,
    addLabel: t('dsAdd'),
    stepperLabels: stepperLabels(t)
  }
}

const PopularGridRow = React.memo(function PopularGridRow({ items, onPressItem, tagCart, title }) {
  const { t } = useTranslation()

  return (
    <View style={dsStyles.popular}>
      <DText variant='h2'>{t(title)}</DText>
      <DText variant='caption' color='inkMuted'>{t('mostOrderedNow')}</DText>
      <View style={dsStyles.grid}>
        {items.map((item) => (
          <ProductCard
            key={item?._id}
            layout='grid'
            style={dsStyles.gridCell}
            {...foodCardProps(item, tagCart, t)}
            onPress={() => onPressItem(item)}
            onAdd={() => onPressItem(item)}
          />
        ))}
      </View>
    </View>
  )
})

const FoodRow = React.memo(function FoodRow({ item, onPressItem, tagCart }) {
  const { t } = useTranslation()
  return (
    <ProductCard
      layout='row'
      style={[dsStyles.foodRow, item?.isOutOfStock ? { opacity: 0.5 } : null]}
      {...foodCardProps(item, tagCart, t)}
      meta={item?.description?.trim() || undefined}
      onPress={() => onPressItem(item)}
      onAdd={() => onPressItem(item)}
    />
  )
})

const dsStyles = StyleSheet.create({
  cartBar: { position: 'absolute', left: space[4], right: space[4] },
  sectionTitle: { paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[3] },
  popular: { paddingHorizontal: space[4], paddingTop: space[4], gap: space[1] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3], marginTop: space[2] },
  gridCell: { width: '47.5%', flexGrow: 1 },
  foodRow: { marginHorizontal: space[4], marginBottom: space[3] }
})

export default Restaurant
