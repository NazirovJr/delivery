import React, { useState, useEffect, useContext, useLayoutEffect, useRef, useCallback, useMemo } from 'react'
import { View, ScrollView, StatusBar, Platform, Alert, StyleSheet } from 'react-native'
import { useQuery } from '@apollo/client'
import gql from 'graphql-tag'
import { getTipping } from '../../apollo/queries'
import { scale } from '../../utils/scaling'
import { LocationContext } from '../../context/Location'
import { theme } from '../../utils/themeColors'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import UserContext from '../../context/User'
import ConfigurationContext from '../../context/Configuration'
import styles from './styles'
import { useRestaurant } from '../../ui/hooks'
import EmptyCart from '../../assets/SVG/imageComponents/EmptyCart'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import analytics from '../../utils/analytics'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import WouldYouLikeToAddThese from './Section'
import { SpecialInstructions } from '../../components/Cart/SpecialInstructions'

import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import OfflineNote from '../../components/OfflineNote/OfflineNote'
import errorText from '../../utils/errorText'
import { populateCart } from '../../utils/populateCart'
import { SkeletonBlock, useMultivendorTheme } from '../../ui/designSystem'
import { AppBar, Button, Card, DText, OptionRow, ProductCard, formatPrice, radius, space, useDastras, stepperLabels } from '../../ui/dastras'

// Constants
const TIPPING = gql`
  ${getTipping}
`

function Cart(props) {
  const Analytics = analytics()
  const navigation = useNavigation()
  const { isLoggedIn, profile, restaurant: cartRestaurant, cart, addQuantity, removeQuantity, clearCart, instructions, setInstructions } = useContext(UserContext)
  const { location } = useContext(LocationContext)
  const { freeDeliveryFrom } = useContext(ConfigurationContext)
  const { c, shadow } = useDastras()
  const insets = useSafeAreaInsets()
  const themeContext = useContext(ThemeContext)
  const { t, i18n } = useTranslation()
  const { tokens } = useMultivendorTheme()
  const currentTheme = {
    isRTL: i18n.dir() === 'rtl',
    ...theme[themeContext.ThemeValue],
    ...tokens
  }
  const [loadingData, setLoadingData] = useState(true)
  const [minimumOrder, setMinimumOrder] = useState('')

  const { data, error, refetch } = useRestaurant(cartRestaurant)
  const restaurant = data?.restaurant
  const foods = useMemo(() => restaurant?.categories?.flatMap((category) => category.foods) ?? [], [restaurant])
  const populatedCart = useMemo(() => populateCart(restaurant, cart), [cart, restaurant])
  const cartTotal = useMemo(() => populatedCart.reduce((total, item) => total + Number(item.price) * item.quantity, 0), [populatedCart])

  const { data: dataTip } = useQuery(TIPPING, {
    fetchPolicy: 'cache-and-network'
  })
  const tip = props?.route.params && props?.route.params.tipAmount ? props?.route.params.tipAmount : null

  const [selectedTip, setSelectedTip] = useState()
  const modalRef = useRef(null)

  useEffect(() => {
    if (tip) {
      setSelectedTip(null)
    } else if (dataTip && !selectedTip) {
      setSelectedTip(dataTip.tips.tipVariations[1])
    }
  }, [tip, data])

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'android') {
        StatusBar.setBackgroundColor(currentTheme.menuBar)
      }
      StatusBar.setBarStyle(themeContext.ThemeValue === 'Dark' ? 'light-content' : 'dark-content')
    }, [currentTheme.menuBar, themeContext.ThemeValue])
  )

  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  useLayoutEffect(() => {
    if (!data?.restaurant) return
    didFocus()
  }, [data])
  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_CART)
    }
    Track()
  }, [])
  // useEffect(() => {
  //   if (cart && cartCount > 0) {
  //     if (
  //       data &&
  //       data?.restaurant &&
  //       (!data?.restaurant?.isAvailable || !isOpen(data?.restaurant))
  //     ) {
  //       showAvailablityMessage()
  //     }
  //   }
  // }, [data])

  const showAvailablityMessage = () => {
    Alert.alert(
      data?.restaurant?.name || '',
      t('restaurantClosed'),
      [
        {
          text: t('backToRestaurants'),
          onPress: () => {
            props?.navigation.navigate({
              name: 'Main',
              merge: true, pop: true
            })
          },
          style: 'cancel'
        },
        {
          text: isLoggedIn && profile ? t('continueBtn') : t('close'),
          onPress: () => {},
          style: 'cancel'
        }
      ],
      { cancelable: true }
    )
  }

  function calculateTotal() {
    return cartTotal.toFixed(2)
  }

  const isBelowMinimumOrder = !!minimumOrder && Number(calculateTotal()) < Number(minimumOrder)

  function didFocus() {
    const { restaurant } = data
    setMinimumOrder(restaurant.minimumOrder)
    setLoadingData(false)
  }

  const { isConnected: connect, setIsConnected: setConnect } = useNetworkStatus()

  function emptyCart() {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3], paddingHorizontal: space[6] }}>
        <EmptyCart width={scale(156)} height={scale(156)} />
        <DText variant='h2' align='center'>{`${t('hungry')}?`}</DText>
        <DText color='inkMuted' align='center'>{t('emptyCart')}</DText>
        <Button
          variant='primary'
          size='lg'
          label={t('emptyCartBtn')}
          onPress={() =>
            props?.navigation.navigate({
              name: 'Main',
              merge: true, pop: true
            })
          }
        />
      </View>
    )
  }
  function loadginScreen() {
    return (
      <View style={styles(currentTheme).cartSkeleton}>
        <SkeletonBlock width='64%' height={18} />
        <SkeletonBlock width='100%' height={64} borderRadius={tokens.radii.lg} />
        <SkeletonBlock width='28%' height={20} style={{ marginTop: tokens.spacing.sm }} />
        {[0, 1].map((item) => (
          <View key={item} style={styles(currentTheme).cartSkeletonRow}>
            <SkeletonBlock width={64} height={64} borderRadius={tokens.radii.md} />
            <View style={styles(currentTheme).cartSkeletonLines}>
              <SkeletonBlock width='72%' height={14} />
              <SkeletonBlock width='48%' height={11} />
              <SkeletonBlock width='36%' height={14} />
            </View>
            <SkeletonBlock width={104} height={40} borderRadius={tokens.radii.round} />
          </View>
        ))}
      </View>
    )
  }
  const deliveryTimeLabel = restaurant?.deliveryTime ? `${restaurant.deliveryTime} ${t('dsMin')}` : ''
  const askClearCart = () => {
    Alert.alert('', t('dsClearCartAsk'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('okText'), style: 'destructive', onPress: () => clearCart() }
    ])
  }
  const header = (
    <View style={{ paddingTop: insets.top, backgroundColor: c.surface }}>
      <AppBar
        title={t('dsCart')}
        subtitle={[restaurant?.name, deliveryTimeLabel].filter(Boolean).join(' · ') || undefined}
        onBack={() => props?.navigation.goBack()}
        backLabel={t('dsBack')}
        actions={cart?.length > 0 ? <Button variant='ghost' size='sm' label={t('dsClear')} onPress={askClearCart} /> : null}
      />
      {!!restaurant && <OfflineNote keys={[`Restaurant:${cartRestaurant}`]} />}
    </View>
  )

  const hasItems = cart?.length > 0
  if (hasItems && !restaurant && (!connect || error)) {
    return (
      <View style={[styles(currentTheme).mainContainer, { backgroundColor: c.surface }]}>
        {header}
        <ErrorView refetchFunctions={[refetch]} errorMessage={connect ? errorText(error, t) : undefined} />
      </View>
    )
  }

  if (hasItems && (!restaurant || loadingData)) {
    return (
      <View style={[styles(currentTheme).mainContainer, { backgroundColor: c.surface }]}>
        {header}
        {loadginScreen()}
      </View>
    )
  }

  const openAddressPicker = () => {
    if (!isLoggedIn) {
      navigation.navigate('CreateAccount')
    } else if (profile?.addresses && !profile.addresses.length) {
      navigation.navigate('AddNewAddress', { prevScreen: 'Cart', latitude: location?.latitude, longitude: location?.longitude })
    } else {
      navigation.navigate('CartAddress', { address: location })
    }
  }

  const openCartItem = (food) => {
    if (!restaurant || !food?.food) return
    navigation.navigate('ItemDetail', {
      food: { ...food.food, restaurant: restaurant._id, restaurantName: restaurant.name },
      addons: restaurant.addons || [],
      options: restaurant.options || [],
      restaurant: restaurant._id,
      cartItem: food.cartItem
    })
  }

  const total = cartTotal
  const addressLabel = location?.deliveryAddress === 'Current Location' ? t('currentLocation') : location?.deliveryAddress

  return (
    <View style={[styles(currentTheme).mainContainer, { backgroundColor: c.surface }]}>
      {header}
      {cart?.length === 0 && emptyCart()}
      {cart?.length > 0 && (
        <>
          <ScrollView showsVerticalScrollIndicator={false} style={styles().flex} contentContainerStyle={ds.content}>
            <View style={ds.items}>
              {populatedCart.map((food, index) => (
                <ProductCard
                  key={food.key || food._id + index}
                  layout='row'
                  title={food.title}
                  meta={food.optionsTitle?.join(', ')}
                  price={parseFloat(food.price) * food.quantity}
                  image={food.image && food.image.trim() !== '' ? food.image : null}
                  quantity={food.quantity}
                  onQuantityChange={(n) => {
                    if (n > food.quantity) addQuantity(food.key)
                    else removeQuantity(food.key)
                  }}
                  addLabel={t('dsAdd')}
                  stepperLabels={stepperLabels(t)}
                  onPress={() => openCartItem(food)}
                />
              ))}
            </View>

            <SpecialInstructions instructions={instructions} onSubmitInstructions={setInstructions} theme={currentTheme} t={t} />

            <View style={ds.block}>
              <DText variant='h3'>{t('dsWhere')}</DText>
              <OptionRow
                icon='pin'
                title={addressLabel || t('dsChooseAddress')}
                sub={t('dsChange')}
                hideControl
                onPress={openAddressPicker}
              />
            </View>

            <View style={ds.block}>
              <DText variant='h3'>{t('titlePayment')}</DText>
              <OptionRow icon='cash' title={t('dsCashCourier')} checked />
            </View>

            <Card style={[ds.totals, { borderColor: c.line }]}>
              <View style={ds.totalRow}>
                <DText color='inkMuted'>{t('dsDishes')}</DText>
                <DText variant='bodyStrong'>{formatPrice(total)}</DText>
              </View>
              <View style={ds.totalRow}>
                <DText color='inkMuted'>{t('dsDelivery')}</DText>
                <DText variant='caption' color='inkMuted'>{t('dsAtCheckout')}</DText>
              </View>
              {freeDeliveryFrom > 0 && <DText variant='caption' color='inkMuted'>{t('dsFreeDeliveryFrom', { amount: formatPrice(freeDeliveryFrom) })}</DText>}
              <View style={[ds.divider, { backgroundColor: c.line }]} />
              <View style={ds.totalRow}>
                <DText variant='h3'>{t('dsTotal')}</DText>
                <DText variant='price'>{formatPrice(total)}</DText>
              </View>
            </Card>

            {foods[0] && <WouldYouLikeToAddThese itemId={foods[0]._id} restaurantId={restaurant?._id} excludeIds={cart.map((item) => item._id)} />}
          </ScrollView>

          <View style={[ds.bottom, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(insets.bottom, space[3]) }, shadow.float]}>
            {isLoggedIn && profile && isBelowMinimumOrder && (
              <DText variant='caption' color='danger'>
                {t('minOrderNotReached', { minOrder: formatPrice(Number(minimumOrder)) })}
              </DText>
            )}
            {isLoggedIn && profile && (
              <Button
                variant='primary'
                size='lg'
                block
                label={t('dsPlaceOrder')}
                trailing={formatPrice(total)}
                disabled={isBelowMinimumOrder}
                onPress={() => navigation.navigate('Checkout')}
              />
            )}
            {!(isLoggedIn && profile) && (
              <Button
                variant='primary'
                size='lg'
                block
                label={t('loginOrSignUp')}
                onPress={() => props?.navigation.navigate({ name: 'CreateAccount' })}
              />
            )}
          </View>
        </>
      )}
    </View>
  )
}

const ds = StyleSheet.create({
  content: { paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[6], gap: space[5] },
  items: { gap: space[3] },
  block: { gap: space[2] },
  totals: { borderWidth: 1, borderRadius: radius.md, gap: space[2] },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
  divider: { height: 1, marginVertical: space[1] },
  bottom: { paddingHorizontal: space[4], paddingTop: space[3], gap: space[2] }
})

export default Cart
