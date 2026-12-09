import React, { useEffect, useMemo, useState } from 'react'
import { Alert, FlatList, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { DText, Icon, IconButton, ProductCard, SearchField, radius, space, useDastras, stepperLabels } from '../../ui/dastras'
import { escapeRegExp } from '../../utils/regex'
import { isOpen } from '../../utils/customFunctions'
import OutOfStockModal from '../OutOfStockModal/OutOfStockModal'

const SearchOverlay = ({ isVisible, onClose, restaurant, navigation }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  const insets = useSafeAreaInsets()
  const [search, setSearch] = useState('')
  const [outOfStockVisible, setOutOfStockVisible] = useState(false)

  useEffect(() => {
    if (!isVisible) setSearch('')
  }, [isVisible])

  const foods = useMemo(() => {
    const all = (restaurant?.categories ?? []).flatMap((category) => category.foods ?? [])
    if (!search) return all
    const regex = new RegExp(escapeRegExp(search), 'i')
    return all.filter((food) => regex.test(food.title ?? '') || regex.test(food.description ?? ''))
  }, [search, restaurant])

  const isRestaurantOpen = restaurant?.isOpen || (restaurant?.isAvailable && isOpen(restaurant))

  const onPressItem = (food) => {
    if (food.isOutOfStock) {
      setOutOfStockVisible(true)
      return
    }
    if (!isRestaurantOpen) {
      Alert.alert('', t('restaurantClosed'), [
        { text: t('close'), onPress: onClose, style: 'cancel' },
        { text: t('seeMenu') }
      ], { cancelable: true })
      return
    }
    navigation.navigate('ItemDetail', {
      food: { ...food, restaurant: restaurant?._id, restaurantName: restaurant?.name },
      addons: restaurant?.addons || [],
      options: restaurant?.options || [],
      restaurant: restaurant?._id
    })
    onClose()
  }

  const renderItem = ({ item }) => {
    const variation = item.variations?.[0] ?? {}
    return (
      <ProductCard
        layout='row'
        title={item.title}
        meta={item.isOutOfStock ? t('dsOutOfStock') : item.description}
        image={item.image}
        icon='basket'
        price={variation.price ?? 0}
        oldPrice={variation.discounted > 0 ? variation.price + variation.discounted : null}
        addLabel={t('dsAdd')}
        stepperLabels={stepperLabels(t)}
        onPress={() => onPressItem(item)}
        onAdd={item.isOutOfStock ? undefined : () => onPressItem(item)}
        style={item.isOutOfStock ? { opacity: 0.5 } : null}
      />
    )
  }

  if (!isVisible) return null

  return (
    <View style={[StyleSheet.absoluteFill, ds.root, { backgroundColor: c.surface, paddingTop: insets.top + space[2] }]}>
      <View style={ds.head}>
        <IconButton icon='close' variant='ghost' label={t('dsClose')} onPress={onClose} />
        <SearchField
          autoFocus
          style={{ flex: 1 }}
          placeholder={t('dsSearchIn', { name: restaurant?.name ?? '' })}
          accessibilityLabel={t('dsSearchIn', { name: restaurant?.name ?? '' })}
          value={search}
          onChangeText={setSearch}
          onClear={search ? () => setSearch('') : undefined}
          clearLabel={t('dsClear')}
        />
      </View>
      <FlatList
        data={foods}
        renderItem={renderItem}
        keyExtractor={(item, index) => `food-item-${item._id || index}`}
        contentContainerStyle={[ds.list, { paddingBottom: insets.bottom + space[6] }]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        windowSize={10}
        keyboardShouldPersistTaps='handled'
        ListEmptyComponent={
          <View style={ds.empty}>
            <View style={[ds.tile, { backgroundColor: c.blueSoft }]}>
              <Icon name='search' size={28} color={c.blue} />
            </View>
            <DText color='inkMuted' style={{ textAlign: 'center' }}>{search ? t('noResults') : t('dsFindWhat')}</DText>
          </View>
        }
      />
      <OutOfStockModal visible={outOfStockVisible} onClose={() => setOutOfStockVisible(false)} />
    </View>
  )
}

const ds = StyleSheet.create({
  root: { zIndex: 1000 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4], paddingBottom: space[3] },
  list: { paddingHorizontal: space[4], gap: space[3] },
  empty: { alignItems: 'center', gap: space[3], paddingTop: space[8] },
  tile: { width: 64, height: 64, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }
})

export default SearchOverlay
