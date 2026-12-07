import React, { useContext } from 'react'
import { View, StyleSheet } from 'react-native'
import { useTranslation } from 'react-i18next'
import { LocationContext } from '../../../context/Location'
import { DText, Icon, Press, radius, space, useDastras } from '../../../ui/dastras'

function Location({ navigation, addresses, modalOn, forwardIcon = false, screenName }) {
  const { t, i18n } = useTranslation()
  const { c } = useDastras()
  const { location } = useContext(LocationContext)
  const isRTL = i18n.dir() === 'rtl'

  const translatedLabel = location?.label === 'Current Location' ? t('currentLocation') : t(location?.label)
  const translatedAddress = location?.deliveryAddress === 'Current Location' ? t('currentLocation') : location?.deliveryAddress

  const onLocationPress = () => {
    if (screenName === 'checkout') {
      if (addresses && !addresses.length) {
        navigation.navigate('AddNewAddress', {
          prevScreen: 'Checkout',
          latitude: location.latitude,
          longitude: location.longitude
        })
      } else {
        navigation.navigate('CartAddress', { address: location })
      }
    } else modalOn()
  }

  return (
    <Press
      accessibilityRole='button'
      onPress={onLocationPress}
      hitSlop={space[2]}
      style={[ds.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      <View style={[ds.icon, { backgroundColor: c.blueSoft }]}>
        <Icon name='pin' size={18} color={c.blue} />
      </View>
      <View style={ds.text}>
        <DText variant='bodyStrong' numberOfLines={1} style={{ lineHeight: 20 }}>
          {translatedAddress?.length > 40 ? `${translatedAddress.slice(0, 40)}...` : translatedAddress}
        </DText>
        <DText variant='caption' color='inkMuted' numberOfLines={1}>{t(translatedLabel)}</DText>
      </View>
      {forwardIcon && <Icon name={isRTL ? 'chevron-left' : 'chevron-right'} size={20} color={c.inkMuted} />}
    </Press>
  )
}

const ds = StyleSheet.create({
  row: { width: '100%', alignItems: 'center', gap: space[2], marginHorizontal: space[2], minHeight: 36 },
  icon: { width: 32, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  // minWidth keeps the address from collapsing to zero beside the icon.
  text: { flex: 1, minWidth: 150 }
})

export default Location
