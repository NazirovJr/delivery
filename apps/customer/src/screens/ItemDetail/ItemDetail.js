import { View, StatusBar, Platform, KeyboardAvoidingView, TextInput, StyleSheet, useWindowDimensions } from 'react-native'
import FrequentlyBoughtTogether from '../Cart/Section'
import { theme } from '../../utils/themeColors'
import analytics from '../../utils/analytics'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import UserContext from '../../context/User'
import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { useFavorite } from '../../components/FavButton/useFavorite'
import { useRestaurant } from '../../ui/hooks'
import { isOpen } from '../../utils/customFunctions'
import { closedText, isSoldOut } from '../../utils/availability'
import askReplaceCart from '../../utils/askReplaceCart'
import { Button, Chip, ChipRow, DText, IconButton, OptionRow, PhotoSlot, QuantityStepper, StatusPill, formatPrice, formatRating, radius, space, useDastras, stepperLabels } from '../../ui/dastras'

// Hooks
import React, { useState, useContext, useLayoutEffect, useEffect, useRef, useCallback } from 'react'
import { useNavigation, useFocusEffect } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, { useAnimatedRef } from 'react-native-reanimated'
import { scale } from '../../utils/scaling'
import useMultivendorTheme from '../../ui/designSystem/useMultivendorTheme'
import { logger } from '@dastras/core'

const ERROR_SCROLL_OFFSET = scale(132)
const PHOTO_HEIGHT = 330

function ItemDetail(props) {
  const { food, addons, options, restaurant, cartItem: editCartItem } = props?.route?.params

  const getVariationWithAddons = (variation) => ({
    ...variation,
    addons: variation?.addons?.map((fa) => {
      const addon = addons?.find((a) => a._id === fa)
      const addonOptions = addon?.options?.map((ao) => {
        return options?.find((o) => o._id === ao)
      })
      return {
        ...addon,
        options: addonOptions
      }
    })
  })

  const getSelectedAddons = () => {
    return editCartItem?.addons?.map((addon) => ({
      ...addon,
      options: addon?.options?.map((option) => options?.find((opt) => opt._id === option._id) || option)
    })) || []
  }

  // States
  const [specialInstructions, setSpecialInstructions] = useState(editCartItem?.specialInstructions || '')
  const [selectedVariation, setSelectedVariation] = useState(getVariationWithAddons(food?.variations?.find((variation) => variation._id === editCartItem?.variation?._id) || food?.variations?.find((variation) => !variation.isOutOfStock) || food?.variations[0]))
  const [selectedAddons, setSelectedAddons] = useState(getSelectedAddons)
  const [quantity, setQuantity] = useState(editCartItem?.quantity || 1)

  const { t, i18n } = useTranslation()
  const navigation = useNavigation()
  const Analytics = analytics()
  const { restaurant: restaurantCart, setCartRestaurant, cart, clearCart, updateCart, addQuantity, addCartItem } = useContext(UserContext)
  const themeContext = useContext(ThemeContext)
  const inset = useSafeAreaInsets()
  const { width, fontScale } = useWindowDimensions()
  // A large font leaves no room for the stepper and the button side by side
  const narrow = width / fontScale < 320
  const { isConnected: connect } = useNetworkStatus()
  const scrollViewRef = useAnimatedRef()
  const addonRefs = useRef({})
  const { c, shadow } = useDastras()
  const { isFavorite, toggleFavorite, loading: favLoading } = useFavorite(restaurant)
  const { data: restaurantData } = useRestaurant(restaurant)
  const restaurantInfo = restaurantData?.restaurant
  const { tokens } = useMultivendorTheme()
  const currentTheme = {
    isRTL: i18n.dir() === 'rtl',
    ...theme[themeContext.ThemeValue],
    ...tokens
  }

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'android') {
        StatusBar.setBackgroundColor(currentTheme.menuBar)
      }
      StatusBar.setBarStyle(themeContext.ThemeValue === 'Dark' ? 'light-content' : 'dark-content')
    }, [currentTheme.menuBar, themeContext.ThemeValue])
  )

  useEffect(() => {
    async function Track() {
      try {
        await Analytics.track(Analytics.events.OPENED_RESTAURANT_ITEM, {
          restaurantID: restaurant,
          foodID: food?._id,
          foodName: food?.title,
          foodRestaurantName: food?.restaurantName
        })
      } catch (error) {
        logger.error('Analytics tracking failed', error)
      }
    }
    Track()
  }, [Analytics, food?._id, food?.restaurantName, food?.title, restaurant])
  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])

  function scrollToError(addonId, totalAddons) {
    setTimeout(() => {
      if (addonRefs.current[addonId] && scrollViewRef.current && totalAddons > 0) {
        addonRefs.current[addonId].measure((x, y, width, height, pageX, pageY) => {
          scrollViewRef.current.scrollTo({
            // Solution: Round the final value to an integer
            y: Math.round(Math.max(0, pageY - ERROR_SCROLL_OFFSET)),
            animated: true
          })
        })
      }
    }, 300)
  }
  async function onPressAddToCart(quantity) {
    const isValidOrder = validateOrderItem()
    if (isValidOrder) {
      Analytics.track(Analytics.events.ADD_TO_CART, {
        title: food?.title,
        restaurantName: food?.restaurantName,
        variations: food?.variations
      })
      if (!restaurantCart || restaurant === restaurantCart) {
        await addToCart(quantity, restaurant !== restaurantCart)
      } else if (food?.restaurant !== restaurantCart) {
        askReplaceCart(t, () => addToCart(quantity, true))
      }
    }
  }

  // Add to cart
  const addToCart = async(quantity, clearFlag) => {
    // The code and the comment belong to the other merchant too
    if (clearFlag && restaurantCart) await clearCart()
    const addons = selectedAddons.map((addon) => ({
      ...addon,
      options: addon?.options?.map(({ _id }) => ({
        _id
      }))
    }))

    const isSameCartItem = (cartItem) => {
      if (cartItem?._id !== food?._id || cartItem?.variation?._id !== selectedVariation?._id) return false
      if (cartItem?.addons?.length !== addons?.length) return false
      return addons?.every((newAddon) => {
        const cartAddon = cartItem.addons?.find((ad) => ad._id === newAddon._id)
        if (!cartAddon || cartAddon?.options?.length !== newAddon?.options?.length) return false
        return newAddon?.options?.every((newOption) => {
          return cartAddon?.options?.some((op) => op._id === newOption._id)
        })
      })
    }

    if (editCartItem?.key) {
      const nextCart = clearFlag ? [] : cart.filter((cartItem) => cartItem.key !== editCartItem.key)
      const cartItem = {
        ...editCartItem,
        _id: food?._id,
        quantity,
        variation: {
          _id: selectedVariation?._id
        },
        addons,
        specialInstructions
      }
      const matchingIndex = nextCart.findIndex(isSameCartItem)

      if (matchingIndex > -1) {
        nextCart[matchingIndex] = {
          ...nextCart[matchingIndex],
          quantity: nextCart[matchingIndex].quantity + quantity
        }
      } else {
        nextCart.push(cartItem)
      }

      await setCartRestaurant(restaurant)
      await updateCart(nextCart)
      navigation.goBack()
      return
    }

    const cartItem = clearFlag
      ? null
      : cart.find(isSameCartItem)

    if (!cartItem) {
      await setCartRestaurant(restaurant)
      await addCartItem(food?._id, selectedVariation?._id, quantity, addons, clearFlag, specialInstructions)
    } else {
      await addQuantity(cartItem?.key, quantity)
    }
    navigation.goBack()
  }

  const onSelectVariation = (variation) => {
    if (variation?._id) {
      setSelectedVariation({
        ...getVariationWithAddons(variation)
      })
    }
  }

  async function onSelectOption(addon, option) {
    const index = selectedAddons?.findIndex((ad) => ad._id === addon._id)
    if (index > -1) {
      if (addon?.quantityMinimum === 1 && addon?.quantityMaximum === 1) {
        selectedAddons[index].options = [option]
      } else {
        const optionIndex = selectedAddons[index].options?.findIndex((opt) => opt._id === option._id)
        if (optionIndex > -1) {
          selectedAddons[index].options = selectedAddons[index].options?.filter((opt) => opt._id !== option._id)
        } else {
          selectedAddons[index].options?.push(option)
        }
        if (!selectedAddons[index].options?.length) {
          selectedAddons.splice(index, 1)
        }
      }
    } else {
      selectedAddons.push({ _id: addon._id, options: [option] })
    }
    setSelectedAddons([...selectedAddons])
  }

  const calculatePrice = useCallback(() => {
    const variation = selectedVariation.price
    let addons = 0
    selectedAddons.forEach((addon) => {
      addons += addon?.options?.reduce((acc, option) => {
        return acc + option?.price
      }, 0)
    })
    return (variation + addons).toFixed(2)
  }, [selectedVariation, addons, selectedAddons])

  function validateOrderItem() {
    let hasError = false
    const validatedAddons = selectedVariation?.addons?.map((addon) => {
      const selected = selectedAddons?.find((ad) => ad._id === addon._id)

      if (!selected && addon?.quantityMinimum === 0) {
        addon.error = false
      } else if (selected && selected?.options?.length >= addon?.quantityMinimum && selected?.options?.length <= addon?.quantityMaximum) {
        addon.error = false
      } else {
        addon.error = true
        if (!hasError) {
          hasError = true
          scrollToError(addon._id, selectedVariation?.addons?.length)
        }
      }
      return addon
    })
    setSelectedVariation({ ...selectedVariation, addons: validatedAddons })
    return !hasError
  }

  const unitPrice = Number(calculatePrice())
  const oldUnitPrice = selectedVariation?.discounted > 0 ? unitPrice + Number(selectedVariation.discounted) : 0
  const blocked = isSoldOut(food) || selectedVariation?.isOutOfStock
    ? t('dsOutOfStock')
    : restaurantInfo && !isOpen(restaurantInfo) ? closedText(restaurantInfo, t) : null
  const minutes = restaurantInfo?.estimatedDeliveryMinutes ?? restaurantInfo?.deliveryTime

  const renderAddon = (addon) => {
    const single = addon?.quantityMinimum === 1 && addon?.quantityMaximum === 1
    const selected = selectedAddons?.find((sel) => sel._id === addon._id)?.options ?? []
    const status = addon?.quantityMinimum === 0 ? t('optional') : t('Required')
    const invalid = addon.error && (selected.length < addon.quantityMinimum || selected.length > addon.quantityMaximum)
    return (
      <View key={addon?._id} ref={(node) => { if (node) addonRefs.current[addon._id] = node }} style={ds.section}>
        <View style={ds.sectionHead}>
          <DText variant='h3' style={{ flex: 1 }}>{addon?.title}</DText>
          <DText variant='caption' color={invalid ? 'danger' : 'inkMuted'}>{status}</DText>
        </View>
        {!!addon?.description && <DText variant='caption' color='inkMuted'>{addon.description}</DText>}
        <View style={ds.options}>
          {addon?.options?.map((option) => (
            <OptionRow
              key={option?._id}
              title={option?.title}
              multiple={!single}
              checked={selected.some((sel) => sel._id === option._id)}
              trailing={option?.price > 0 ? `+${formatPrice(option.price)}` : undefined}
              onPress={() => onSelectOption(addon, option)}
            />
          ))}
        </View>
        {invalid && <DText variant='caption' color='danger' accessibilityLiveRegion='polite'>{t('selectOptionforAddon')}</DText>}
      </View>
    )
  }

  if (!connect && !restaurantData?.restaurant) return <ErrorView />
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: c.surface }}>
      <Animated.ScrollView
        ref={scrollViewRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: space[6] }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps='handled'
      >
        <View>
          <PhotoSlot uri={food?.image} rounded={false} ratio={undefined} style={{ height: PHOTO_HEIGHT, aspectRatio: undefined }} icon='bowl' iconSize={48} />
          <View style={[ds.photoActions, { top: inset.top + space[2] }]}>
            <IconButton icon='chevron-left' label={t('dsBack')} variant='glass' onPress={() => navigation.goBack()} />
            <IconButton icon='heart' label={t('dsFavourite')} variant={isFavorite ? 'blue' : 'glass'} disabled={favLoading} onPress={toggleFavorite} />
          </View>
        </View>

        <View style={[ds.sheet, { backgroundColor: c.surface }]}>
          <View style={ds.pills}>
            {!!restaurantInfo?.reviewData?.ratings && <StatusPill icon='star' label={`${formatRating(restaurantInfo.reviewData.ratings)} · ${restaurantInfo.reviewCount ?? 0}`} />}
            {!!minutes && <StatusPill icon='clock' label={`${minutes} ${t('dsMin')}`} />}
            {!!restaurantInfo && (isOpen(restaurantInfo)
              ? <StatusPill tone='blue' icon='check' label={t('Open')} />
              : <StatusPill tone='danger' icon='close' label={closedText(restaurantInfo, t)} />)}
          </View>
          <DText variant='h1'>{food?.title}</DText>
          <View style={ds.priceRow}>
            <DText variant='price'>{formatPrice(unitPrice)}</DText>
            {oldUnitPrice > unitPrice && <DText variant='caption' color='inkMuted' style={{ textDecorationLine: 'line-through' }}>{formatPrice(oldUnitPrice)}</DText>}
          </View>
          {!!food?.description?.trim() && <DText variant='bodyLg' color='inkMuted'>{food.description}</DText>}
          {!!food?.restaurantName && <DText variant='caption' color='inkMuted'>{food.restaurantName}</DText>}

          {food?.variations?.length > 1 && (
            <View style={ds.section}>
              <DText variant='h3'>{t('dsPortion')}</DText>
              <ChipRow style={{ paddingHorizontal: 0 }}>
                {food.variations.map((variation) => (
                  <Chip
                    key={variation._id}
                    label={`${variation.title} · ${variation.isOutOfStock ? t('dsOutOfStock') : formatPrice(variation.price)}`}
                    selected={selectedVariation?._id === variation._id}
                    onPress={() => onSelectVariation(variation)}
                  />
                ))}
              </ChipRow>
            </View>
          )}

          {selectedVariation?.addons?.map(renderAddon)}

          <View style={ds.section}>
            <DText variant='h3'>{t('specialInstructions')}</DText>
            <View style={[ds.input, { backgroundColor: c.surfaceRaised, borderColor: c.line }]}>
              <TextInput
                style={[ds.inputText, { color: c.ink }]}
                placeholder={t('noMayo')}
                placeholderTextColor={c.inkMuted}
                multiline
                value={specialInstructions}
                onChangeText={setSpecialInstructions}
                maxLength={144}
              />
            </View>
          </View>

          <FrequentlyBoughtTogether itemId={food?._id} restaurantId={restaurant} title={t('frequentlyBoughtTogether')} />
        </View>
      </Animated.ScrollView>

      <View style={[ds.bottomBar, narrow && ds.bottomBarNarrow, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(inset.bottom, space[3]) }, shadow.float]}>
        <QuantityStepper {...stepperLabels(t)} size='lg' tone='quiet' value={quantity} min={1} onChange={setQuantity} />
        <Button
          variant='primary'
          size='lg'
          style={narrow ? ds.addNarrow : { flex: 1 }}
          label={blocked ?? t('dsAddToCart')}
          trailing={blocked ? undefined : formatPrice(unitPrice * quantity)}
          disabled={!!blocked}
          onPress={() => onPressAddToCart(quantity)}
        />
      </View>
    </KeyboardAvoidingView>
  )
}

const ds = StyleSheet.create({
  bottomBarNarrow: { flexDirection: 'column' },
  addNarrow: { alignSelf: 'stretch' },
  photoActions: { position: 'absolute', paddingVertical: 2, marginTop: -2, left: space[4], right: space[4], flexDirection: 'row', justifyContent: 'space-between' },
  sheet: {
    marginTop: -radius.xl,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: space[6],
    paddingHorizontal: space[5],
    gap: space[2]
  },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: space[2] },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  section: { marginTop: space[4], gap: space[2] },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  options: { gap: space[2] },
  input: { minHeight: 52, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space[4], justifyContent: 'center' },
  inputText: { fontFamily: 'Onest-Regular', fontSize: 15, lineHeight: 22, paddingVertical: space[3] },
  bottomBar: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingTop: space[3] }
})

export default ItemDetail
