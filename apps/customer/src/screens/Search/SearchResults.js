import React, { useContext } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import NewRestaurantCard from '../../components/Main/RestaurantCard/NewRestaurantCard'
import ConfigurationContext from '../../context/Configuration'
import { Button, DText, ProductCard, SectionHead, Spinner, space, useDastras } from '../../ui/dastras'
import { isOpen, sortRestaurantsByOpenStatus } from '../../utils/customFunctions'
import { closedText, isSoldOut } from '../../utils/availability'
import { errorText } from '../../utils/errorText'
import { storeSearch } from '../../utils/recentSearch'
import { sortDishes } from '../../utils/searchText'
import useOpenDish from './useOpenDish'

const SearchResults = ({ search, state, found, error, refetch }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  const configuration = useContext(ConfigurationContext)
  const navigation = useNavigation()
  const openDish = useOpenDish()

  if (state === 'idle') return null
  if (state === 'loading') return <Spinner />

  if (state !== 'results') {
    const offerErrand = state === 'empty' && configuration?.errandEnabled
    return (
      <View style={[ds.box, { backgroundColor: c.surfaceRaised, borderColor: c.line }]}>
        <DText variant='body' color='inkMuted' align='center'>
          {state === 'error' ? errorText(error, t) : t(offerErrand ? 'searchNotFound' : 'noResults')}
        </DText>
        {state === 'error' && <Button variant='primary' label={t('dsTryAgain')} onPress={() => refetch().catch(() => {})} />}
        {offerErrand && (
          <Button variant='primary' label={t('searchErrandButton')} onPress={() => navigation.navigate('ErrandShopping', { details: search.trim() })} />
        )}
      </View>
    )
  }

  const dishes = sortDishes(found.foods, isOpen)
  const places = sortRestaurantsByOpenStatus(found.restaurants)
  const rows = [
    ...(dishes.length ? [{ key: 'dishes', title: t('searchDishes') }] : []),
    ...dishes.map((hit) => ({ key: `food-${hit.food._id}`, hit })),
    ...(places.length ? [{ key: 'places', title: t('searchPlaces') }] : []),
    ...places.map((place) => ({ key: `place-${place._id}`, place }))
  ]

  const renderDish = (hit) => {
    const { food, restaurant } = hit
    const variation = food.variations?.find((item) => !item.isOutOfStock) ?? food.variations?.[0]
    const status = isSoldOut(food) ? t('dsOutOfStock') : !isOpen(restaurant) ? closedText(restaurant, t) : null
    return (
      <ProductCard
        layout='row'
        title={food.title}
        meta={[status, restaurant.name].filter(Boolean).join(' · ')}
        image={food.image}
        icon='basket'
        price={variation?.price ?? 0}
        oldPrice={variation?.discounted > 0 ? variation.price + variation.discounted : null}
        onPress={() => {
          storeSearch(search.trim())
          openDish(hit)
        }}
        style={status ? ds.unavailable : null}
      />
    )
  }

  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.key}
      contentContainerStyle={ds.list}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps='handled'
      renderItem={({ item }) => {
        if (item.hit) return renderDish(item.hit)
        if (item.place) return <NewRestaurantCard {...item.place} isSearch={search.trim()} fullWidth isOpen={isOpen(item.place)} />
        return <SectionHead title={item.title} />
      }}
    />
  )
}

const ds = StyleSheet.create({
  list: { gap: space[3], paddingBottom: space[6] },
  box: { minHeight: 120, alignItems: 'center', justifyContent: 'center', gap: space[3], padding: space[4], borderRadius: 16, borderWidth: 1 },
  unavailable: { opacity: 0.6 }
})

export default SearchResults
