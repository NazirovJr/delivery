import React, { useCallback } from 'react'
import { View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { BANNER_PARAMETERS } from '../../../utils/banner-routes'
import { PromoCard, space } from '../../../ui/dastras'

// One promo card from the first banner; a static navy card when there are none.
const Banner = ({ banners }) => {
  const navigation = useNavigation()
  const { t } = useTranslation()
  const banner = banners?.[0]

  const onPress = useCallback(() => {
    if (!banner) {
      navigation.navigate('Menu', { selectedType: 'restaurant', queryType: 'restaurant', shopType: 'restaurant' })
      return
    }
    if (banner.action === 'Navigate Specific Restaurant') {
      navigation.navigate('Restaurant', { _id: banner.screen })
      return
    }
    const route = BANNER_PARAMETERS[banner.screen]
    if (!route?.name) return
    navigation.navigate(route.name, {
      selectedType: route.selectedType ?? 'restaurant',
      queryType: route.queryType ?? 'restaurant'
    })
  }, [banner, navigation])

  return (
    <View style={{ paddingHorizontal: space[4] }}>
      <PromoCard
        kicker={t('dsPromoKicker')}
        title={banner?.title || t('dsPromoTitle')}
        text={banner?.description || t('dsPromoText')}
        cta={t('dsPromoCta')}
        onCta={onPress}
        seed={1}
      />
    </View>
  )
}

export default React.memo(Banner)
