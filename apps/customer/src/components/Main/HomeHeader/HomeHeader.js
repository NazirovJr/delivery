import React, { useContext } from 'react'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { LocationContext } from '../../../context/Location'
import { AppBar, CategoryTile, IconButton, SearchField, space } from '../../../ui/dastras'

// Menu params per service tile; a tile is shown only when such a merchant is nearby.
const SERVICES = [
  { key: 'restaurant', icon: 'bowl', label: 'dsCatFood', params: { selectedType: 'restaurant', queryType: 'restaurant', shopType: 'restaurant' } },
  { key: 'grocery', icon: 'basket', label: 'dsCatGrocery', params: { selectedType: 'grocery', queryType: 'grocery', shopType: 'grocery' } },
  { key: 'pharmacy', icon: 'pharmacy', label: 'dsCatPharmacy', params: { selectedType: 'pharmacy', queryType: 'restaurant', shopType: 'pharmacy' } },
  { key: 'parcel', icon: 'parcel', label: 'dsCatParcel', params: { selectedType: 'parcel', queryType: 'restaurant', shopType: 'parcel' } }
]

function HomeHeader({ onOpenAddress, shopTypes, children }) {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const insets = useSafeAreaInsets()
  const { location } = useContext(LocationContext)
  const address = location?.deliveryAddress === 'Current Location' ? t('currentLocation') : location?.deliveryAddress
  const services = SERVICES.filter((s) => shopTypes.includes(s.key))

  return (
    <View style={{ paddingTop: insets.top, gap: space[3] }}>
      <AppBar
        location
        title={address || t('selectLocation')}
        subtitle={t('dsDelivery')}
        onLocation={onOpenAddress}
        actions={<IconButton icon='chat' label={t('dsSupport')} onPress={() => navigation.navigate('Help')} />}
      />
      {children}
      <View style={{ paddingHorizontal: space[4] }}>
        <Pressable accessibilityRole='search' onPress={() => navigation.navigate('Search')}>
          <View pointerEvents='none'>
            <SearchField editable={false} placeholder={t('dsSearchPlaceholder')} accessibilityLabel={t('search')} />
          </View>
        </Pressable>
      </View>
      {services.length > 1 && (
        <View style={{ flexDirection: 'row', gap: space[2], paddingHorizontal: space[4] }}>
          {services.map((s) => (
            <View key={s.key} style={{ flex: 1 }}>
              <CategoryTile
                icon={s.icon}
                label={t(s.label)}
                tone='blue'
                onPress={() => navigation.navigate('Menu', { ...s.params, collection: null, isShopType: false, menuTitle: s.label })}
              />
            </View>
          ))}
        </View>
      )}
    </View>
  )
}

export default React.memo(HomeHeader)
