import React, { useContext, useRef, useState, useMemo } from 'react'
import { View, StatusBar, Animated, StyleSheet } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { useNavigation } from '@react-navigation/native'
import { useRestaurant } from '../../ui/hooks'
import ConfigurationContext from '../../context/Configuration'
import UserContext from '../../context/User'
import RestaurantDetailHeader from './RestaurantDetailHeader/RestaurantDetailHeader'
import RestaurantSections from './RestaurantSection/RestaurantSection'
import RestaurantCompactHeader from './RestaurntCompactHeader/RestaurantCompactHeader'
import RestaurantDetailSkeleton from './RestaurantDetailSkeleton'
import SearchOverlay from '../SearchOverlay/searchOverlay'
import { CartBar, space, useDastras } from '../../ui/dastras'
import { populateCart } from '../../utils/populateCart'
import { scale } from '../../utils/scaling'
import { searchOverlayTheme } from '../../utils/searchOverlayTheme'

const HEADER_FALLBACK_HEIGHT = scale(440)
const COMPACT_BAR_HEIGHT = 56

function NewRestaurantDetailDesign(props) {
  const { t, i18n } = useTranslation()
  const { c, scheme } = useDastras()
  const insets = useSafeAreaInsets()
  const { cartCount, cart } = useContext(UserContext)
  const navigation = useNavigation()
  const configuration = useContext(ConfigurationContext)

  const restaurant = props?.route.params
  const restaurantId = restaurant?._id

  const scrollOffsetY = useRef(new Animated.Value(0)).current
  const collapsedRef = useRef(false)

  const [isCollapsed, setIsCollapsed] = useState(false)
  const [headerHeight, setHeaderHeight] = useState(HEADER_FALLBACK_HEIGHT)
  const compactHeight = insets.top + COMPACT_BAR_HEIGHT
  const headerScrollDistance = Math.max(1, headerHeight - compactHeight)

  const overlayTheme = useMemo(() => searchOverlayTheme(c, i18n.dir() === 'rtl'), [c, i18n])

  const [isSearchVisible, setIsSearchVisible] = useState(false)
  const { data: restaurantData, loading } = useRestaurant(restaurantId)

  const isRestaurantOpen = restaurantData?.restaurant?.isOpen ?? restaurant?.isOpen
  const isAvailable = restaurantData?.restaurant?.isAvailable ?? restaurant?.isAvailable

  const headerTranslateY = scrollOffsetY.interpolate({
    inputRange: [0, headerScrollDistance],
    outputRange: [0, -headerScrollDistance],
    extrapolate: 'clamp'
  })

  const headerOpacity = scrollOffsetY.interpolate({
    inputRange: [0, headerScrollDistance * 0.88],
    outputRange: [1, 0],
    extrapolate: 'clamp'
  })

  const collapsedHeaderOpacity = scrollOffsetY.interpolate({
    inputRange: [headerScrollDistance * 0.84, headerScrollDistance],
    outputRange: [0, 1],
    extrapolate: 'clamp'
  })

  const handleScroll = Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollOffsetY } } }],
    {
      useNativeDriver: true,
      listener: (event) => {
        const nextCollapsed = event.nativeEvent.contentOffset.y >= headerScrollDistance * 0.9
        if (collapsedRef.current !== nextCollapsed) {
          collapsedRef.current = nextCollapsed
          setIsCollapsed(nextCollapsed)
        }
      }
    }
  )

  const handleNavigateToAbout = () => {
    navigation.navigate('About', { restaurantObject: { ...restaurantData?.restaurant } })
  }

  const mergedRestaurant = {
    ...restaurant,
    ...(restaurantData?.restaurant || {}),
    latitude: restaurantData?.restaurant ? restaurantData.restaurant.location.coordinates[1] : '',
    longitude: restaurantData?.restaurant ? restaurantData.restaurant.location.coordinates[0] : '',
    isOpen: isRestaurantOpen,
    isAvailable
  }

  const cartTotal = useMemo(
    () => populateCart(restaurantData?.restaurant, cart).reduce((sum, item) => sum + Number(item.price) * item.quantity, 0),
    [cart, restaurantData]
  )

  const statusBar = (
    <StatusBar
      barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'}
      backgroundColor='transparent'
      translucent
    />
  )

  if (loading) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: c.surface }]} edges={['right', 'left', 'bottom']}>
        {statusBar}
        <RestaurantDetailSkeleton />
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: c.surface }]} edges={['right', 'left', 'bottom']}>
      {statusBar}

      <Animated.View
        pointerEvents='box-none'
        style={[styles.header, { backgroundColor: c.surface, transform: [{ translateY: headerTranslateY }] }]}
      >
        <Animated.View
          pointerEvents={isCollapsed ? 'none' : 'box-none'}
          style={{ opacity: headerOpacity }}
          onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}
        >
          <RestaurantDetailHeader
            restaurant={mergedRestaurant}
            configuration={configuration}
            t={t}
            navigation={props.navigation}
            onOpenSearch={() => setIsSearchVisible(true)}
          />
        </Animated.View>

        <Animated.View
          pointerEvents={isCollapsed ? 'box-none' : 'none'}
          style={[styles.compact, { opacity: collapsedHeaderOpacity, height: compactHeight, top: headerScrollDistance }]}
        >
          <RestaurantCompactHeader
            navigation={navigation}
            restaurantData={{ restaurant: mergedRestaurant }}
            handleOpenSearch={() => setIsSearchVisible(true)}
            handleNavigateToAbout={handleNavigateToAbout}
          />
        </Animated.View>
      </Animated.View>

      <Animated.ScrollView
        scrollEventThrottle={16}
        onScroll={handleScroll}
        style={styles.flex}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        bounces
        alwaysBounceVertical
        keyboardShouldPersistTaps='handled'
        contentContainerStyle={{ paddingTop: headerHeight }}
      >
        <RestaurantSections
          restaurantId={restaurantId}
          navigation={props.navigation}
          restaurant={mergedRestaurant}
        />
      </Animated.ScrollView>

      <SearchOverlay
        isVisible={isSearchVisible}
        onClose={() => setIsSearchVisible(false)}
        currentTheme={overlayTheme}
        configuration={configuration}
        restaurant={mergedRestaurant}
        navigation={props.navigation}
      />

      {cartCount > 0 && (
        <View pointerEvents='box-none' style={styles.cartBar}>
          <CartBar
            count={cartCount}
            total={cartTotal}
            eta={`${mergedRestaurant?.deliveryTime ?? '...'} ${t('dsMin')}`}
            label={t('dsCart')}
            onPress={() => navigation.navigate('Cart')}
          />
        </View>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
  compact: { position: 'absolute', left: 0, right: 0, zIndex: 999 },
  cartBar: { position: 'absolute', left: space[4], right: space[4], bottom: space[4] }
})

export default NewRestaurantDetailDesign
