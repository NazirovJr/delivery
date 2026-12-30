import React, { useCallback } from 'react'
import { View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { BANNER_PARAMETERS } from '../../../utils/banner-routes'
import { PromoCard, space } from '../../../ui/dastras'

// One promo card from the first banner of the office; nothing without one.
const Banner = ({ banners }) => {
  const navigation = useNavigation()
  const { t } = useTranslation()
  const banner = banners?.[0]

  const onPress = useCallback(() => {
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

  if (!banner?.title) return null
  const hasTarget = banner.action === 'Navigate Specific Restaurant' || !!BANNER_PARAMETERS[banner.screen]?.name

  return (
    <View style={{ paddingHorizontal: space[4], marginTop: space[4] }}>
      <PromoCard
        title={banner.title}
        text={banner.description}
        cta={hasTarget ? t('dsPromoCta') : undefined}
        onCta={onPress}
        seed={1}
      />
    </View>
  )
}

export default React.memo(Banner)
