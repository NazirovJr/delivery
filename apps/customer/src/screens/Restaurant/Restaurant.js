import React, { useState, useContext, useMemo, useCallback } from 'react'
import { BackHandler, View, StatusBar, Dimensions, FlatList, StyleSheet } from 'react-native'
import Animated, { useSharedValue, useAnimatedScrollHandler } from 'react-native-reanimated'
import { useFocusEffect } from '@react-navigation/native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { useIsOnline } from '@dastras/core'
import ImageHeader, { CategoryTabsRow } from '../../components/Restaurant/ImageHeader'
import RestaurantHero from '../../components/Restaurant/RestaurantHero'
import DishCard from '../../components/Restaurant/DishCard'
import MenuSkeleton from '../../components/Restaurant/MenuSkeleton'
import useMenu from '../../components/Restaurant/useMenu'
import useCategoryScroll from '../../components/Restaurant/useCategoryScroll'
import SearchOverlay from '../../components/SearchOverlay/searchOverlay'
import CartButton from '../../components/Cart/CartButton'
import ErrorView from '../../components/ErrorView/ErrorView'
import OfflineNote from '../../components/OfflineNote/OfflineNote'
import UserContext from '../../context/User'
import { useRestaurant } from '../../ui/hooks'
import { AppBar, DText, space, useDastras } from '../../ui/dastras'
import errorText from '../../utils/errorText'
import { IMAGE_LINK } from '../../utils/constants'
import { isOpen } from '../../utils/customFunctions'
import { scale } from '../../utils/scaling'
import { resolveRestaurantImage as resolveImage } from '../../utils/resolveImageUrl'

const AnimatedFlatList = Animated.createAnimatedComponent(FlatList)
const HERO_FADE_DISTANCE = Dimensions.get('screen').height * 0.32
const LIST_BOTTOM_PADDING = scale(120)

function resolveRestaurantImage(restaurant, params) {
  return resolveImage({
    imageWebp: params.imageWebp || restaurant?.imageWebp,
    image: params.image || params.restaurantImage || restaurant?.image || restaurant?.restaurantImage,
    logoWebp: params.logoWebp || restaurant?.logoWebp,
    logo: params.logo || restaurant?.logo,
    imageAvif: params.imageAvif || restaurant?.imageAvif,
    logoAvif: params.logoAvif || restaurant?.logoAvif
  }) || IMAGE_LINK
}

// One screen for a cafe and a shop
function Restaurant({ route, navigation }) {
  const params = route.params
  const restaurantId = params._id
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const online = useIsOnline()
  // Offline the note above the photo takes the status bar space
  const headerInset = online ? insets.top : 0
  const scrollY = useSharedValue(0)
  const { c, scheme } = useDastras()
  const [searchOpen, setSearchOpen] = useState(false)
  const { restaurant: restaurantCart, cartCount } = useContext(UserContext)
  const { data, refetch, networkStatus, loading, error } = useRestaurant(restaurantId)
  const restaurant = data?.restaurant
  const { rows, categories } = useMenu(restaurant, restaurantId)
  const { listRef, activeCategoryIndex, onPressCategory, ...listProps } = useCategoryScroll(rows)

  useFocusEffect(
    useCallback(() => {
      StatusBar.setBarStyle(scheme === 'dark' ? 'light-content' : 'dark-content')
    }, [scheme])
  )

  // The phone's back button closes the menu search first
  useFocusEffect(
    useCallback(() => {
      if (!searchOpen) return undefined
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        setSearchOpen(false)
        return true
      })
      return () => subscription.remove()
    }, [searchOpen])
  )

  const scrollHandler = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y
  })

  const deliveryMinutes = restaurant?.estimatedDeliveryMinutes ?? restaurant?.deliveryTime ?? '...'
  const title = restaurant?.name ?? params.name ?? ''

  const aboutObject = useMemo(
    () => ({
      latitude: restaurant ? restaurant.location.coordinates[1] : '',
      longitude: restaurant ? restaurant.location.coordinates[0] : '',
      address: restaurant ? restaurant.address : '',
      restaurantId,
      restaurantName: params.name ?? restaurant?.name,
      restaurantImage: resolveRestaurantImage(restaurant, params),
      restaurantLogo: restaurant?.logo ?? params.logo ?? '',
      restaurantCuisines: restaurant?.cuisines ?? [],
      restaurantTax: params.tax ?? restaurant?.tax,
      restaurantMinOrder: params.minimumOrder ?? restaurant?.minimumOrder,
      deliveryTime: restaurant?.deliveryTime ?? '...',
      minimumOrder: restaurant?.minimumOrder ?? '...',
      average: restaurant?.reviewData?.ratings ?? '...',
      total: restaurant?.reviewData?.total ?? '...',
      reviews: restaurant?.reviewData?.reviews ?? '...',
      isAvailable: restaurant?.isAvailable ?? true,
      openingTimes: restaurant?.openingTimes ?? [],
      phone: restaurant?.phone ?? '',
      shopType: restaurant?.shopType ?? params.shopType,
      restaurantUrl: restaurant?.restaurantUrl ?? '',
      IsOpen: isOpen(restaurant),
      reviewsCount: restaurant?.reviewCount ?? '...',
      _id: restaurantId
    }),
    [params, restaurant, restaurantId]
  )

  const openDish = useCallback(
    (food) => {
      navigation.navigate('ItemDetail', {
        food: { ...food, restaurant: restaurant._id, restaurantName: restaurant.name },
        addons: restaurant.addons,
        options: restaurant.options,
        restaurant: restaurant._id
      })
    },
    [navigation, restaurant]
  )

  const renderRow = useCallback(
    ({ item }) => {
      switch (item.type) {
        case 'hero':
          return <RestaurantHero aboutObject={aboutObject} displayedDeliveryMinutes={deliveryMinutes} scrollY={scrollY} fadeDistance={HERO_FADE_DISTANCE} />
        case 'category-tabs':
          return <CategoryTabsRow categories={categories} activeCategoryIndex={activeCategoryIndex} onPressCategory={onPressCategory} />
        case 'section-title':
          return <DText variant='h2' style={styles.sectionTitle}>{item.title}</DText>
        case 'sub-title':
          return <DText variant='bodyStrong' color='inkMuted' style={styles.subTitle}>{item.title}</DText>
        default:
          return <DishCard food={item.food} restaurant={restaurant} onOpen={() => openDish(item.food)} style={styles.card} />
      }
    },
    [aboutObject, activeCategoryIndex, categories, deliveryMinutes, onPressCategory, openDish, restaurant, scrollY]
  )

  if (error && !restaurant) {
    return (
      <View style={[styles.flex, { backgroundColor: c.surface, paddingTop: insets.top }]}>
        <AppBar title={title} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
        <ErrorView refetchFunctions={[refetch]} errorMessage={online ? errorText(error, t) : undefined} />
      </View>
    )
  }

  const header = (
    <ImageHeader
      title={title}
      onSearch={() => setSearchOpen(true)}
      scrollY={scrollY}
      insetTop={headerInset}
      collapseDistance={HERO_FADE_DISTANCE}
    />
  )

  if (loading && !restaurant) {
    return (
      <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.flex, { backgroundColor: c.surface }]}>
        {header}
        <MenuSkeleton />
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.flex, { backgroundColor: c.surface }]}>
      <View style={styles.flex}>
        <OfflineNote keys={[`Restaurant:${restaurantId}`]} style={{ paddingTop: insets.top + space[2] }} />
        {header}
        <AnimatedFlatList
          style={styles.flex}
          ref={listRef}
          data={rows}
          renderItem={renderRow}
          keyExtractor={(item) => item.key}
          extraData={activeCategoryIndex}
          stickyHeaderIndices={[1]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps='handled'
          refreshing={networkStatus === 4}
          onRefresh={() => networkStatus >= 7 && refetch()}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          {...listProps}
          contentContainerStyle={{ paddingBottom: LIST_BOTTOM_PADDING }}
          initialNumToRender={8}
          maxToRenderPerBatch={6}
          updateCellsBatchingPeriod={16}
          windowSize={7}
        />

        <SearchOverlay
          isVisible={searchOpen}
          onClose={() => setSearchOpen(false)}
          restaurant={restaurant}
          onOpen={openDish}
        />

        {cartCount > 0 && restaurantCart === restaurantId && (
          <View pointerEvents='box-none' style={[styles.cartBar, { bottom: Math.max(insets.bottom, space[4]) }]}>
            <CartButton eta={`${deliveryMinutes} ${t('dsMin')}`} />
          </View>
        )}
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Above the search overlay
  cartBar: { position: 'absolute', left: space[4], right: space[4], zIndex: 1001 },
  sectionTitle: { paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[3] },
  subTitle: { paddingHorizontal: space[4], paddingBottom: space[2] },
  card: { marginHorizontal: space[4], marginBottom: space[3] }
})

export default Restaurant
