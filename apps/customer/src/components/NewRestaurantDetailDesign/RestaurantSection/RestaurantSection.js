import React from 'react'
import { Alert, FlatList, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useRestaurantQueries } from '../../../ui/hooks/useRestaurantScreenNewDesign'
import ShimmerImage from '../../ShimmerImage/ShimmerImage'
import { SkeletonBlock } from '../../../ui/designSystem'
import { Card, DText, ProductCard, SectionHead, radius, space, stepperLabels } from '../../../ui/dastras'
import { isOpen } from '../../../utils/customFunctions'
import { calculateDiscountedPrice } from '../../../utils/calculateDiscountedPrice'
import { scale } from '../../../utils/scaling'

const POPULAR_CARD_WIDTH = scale(168)

const PopularSkeleton = () => (
  <View style={styles.section}>
    <SkeletonBlock width={scale(120)} height={scale(24)} borderRadius={radius.xs} />
    <View style={styles.skeletonRow}>
      {[0, 1].map((i) => (
        <SkeletonBlock key={i} width={POPULAR_CARD_WIDTH} height={scale(190)} borderRadius={radius.md} />
      ))}
    </View>
  </View>
)

const CategoriesSkeleton = () => (
  <View style={styles.section}>
    <SkeletonBlock width={scale(180)} height={scale(24)} borderRadius={radius.xs} />
    <View style={styles.grid}>
      {[0, 1, 2, 3].map((i) => (
        <SkeletonBlock key={i} width='47.5%' height={scale(130)} borderRadius={radius.md} />
      ))}
    </View>
  </View>
)

const RestaurantSections = ({ restaurantId, navigation, restaurant }) => {
  const { t } = useTranslation()
  const { popularItems, categories } = useRestaurantQueries(restaurantId)

  const isRestaurantClosed = !restaurant?.isAvailable || !isOpen(restaurant)

  const handleItemClick = (item) => {
    if (isRestaurantClosed) {
      Alert.alert('', t('restaurantClosed'), [{ text: t('okText') }], { cancelable: true })
      return
    }
    navigation.navigate('ItemDetail', {
      food: { ...item, restaurant: restaurantId, restaurantName: restaurant?.name },
      addons: restaurant?.addons || [],
      options: restaurant?.options || [],
      restaurant: restaurantId
    })
  }

  const handleCategoryClick = (category) => {
    if (isRestaurantClosed) {
      Alert.alert('', t('restaurantClosed'), [
        { text: t('close'), onPress: () => {}, style: 'cancel' },
        { text: t('seeMenu'), onPress: () => {} }
      ], { cancelable: true })
      return
    }
    navigation.navigate('CategoryPage', {
      category,
      restaurantId,
      restaurantName: restaurant?.name,
      deliveryTime: restaurant?.deliveryTime || '15-20'
    })
  }

  const renderPopularItem = ({ item }) => {
    const variation = item.variations?.[0]
    const price = Number(variation?.price || 0)
    const discount = Number(variation?.discounted || 0)
    return (
      <ProductCard
        layout='grid'
        icon='basket'
        style={{ width: POPULAR_CARD_WIDTH }}
        title={item.title}
        price={price}
        oldPrice={discount > 0 ? calculateDiscountedPrice(price, discount) : null}
        image={item?.image && String(item.image).trim() !== '' ? item.image : null}
        addLabel={t('dsAdd')}
        stepperLabels={stepperLabels(t)}
        onPress={() => handleItemClick(item)}
        onAdd={() => handleItemClick(item)}
      />
    )
  }

  const renderCategory = (category) => (
    <View key={category.id} style={styles.categoryCell}>
      <Card padded={false} onPress={() => handleCategoryClick(category)} style={styles.categoryCard}>
        <ShimmerImage
          imageUrl={category?.url && String(category.url).trim() !== '' ? category.url : null}
          style={styles.categoryImage}
          resizeMode='cover'
          fallbackIcon='basket'
        />
        <View style={styles.categoryTitle}>
          <DText variant='bodyStrong' numberOfLines={2}>{category.category_name}</DText>
        </View>
      </Card>
    </View>
  )

  return (
    <View style={styles.container}>
      {popularItems.loading
        ? <PopularSkeleton />
        : popularItems.data?.length > 0 && (
          <View style={styles.section}>
            <SectionHead title={t('Popular')} style={styles.head} />
            <FlatList
              data={popularItems.data}
              renderItem={renderPopularItem}
              keyExtractor={(item) => item._id}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0, marginHorizontal: -space[4] }}
              contentContainerStyle={styles.popularList}
              ItemSeparatorComponent={() => <View style={{ width: space[3] }} />}
            />
          </View>
        )}

      {categories.loading
        ? <CategoriesSkeleton />
        : (
          <View style={styles.section}>
            <SectionHead title={t('dsFindWhat')} style={styles.head} />
            <View style={styles.grid}>
              {categories.data?.map(renderCategory)}
            </View>
          </View>
          )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { paddingBottom: space[10] * 3 },
  section: { paddingHorizontal: space[4], paddingTop: space[5], gap: space[3] },
  head: { paddingTop: 0 },
  skeletonRow: { flexDirection: 'row', gap: space[3] },
  popularList: { paddingHorizontal: space[4], paddingBottom: space[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  categoryCell: { width: '47.5%', flexGrow: 1 },
  categoryCard: { overflow: 'hidden' },
  categoryImage: { width: '100%', height: scale(100) },
  categoryTitle: { padding: space[3], minHeight: scale(56), justifyContent: 'center' }
})

export default RestaurantSections
