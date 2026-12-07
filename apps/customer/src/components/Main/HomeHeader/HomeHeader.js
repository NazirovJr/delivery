import React, { useContext } from 'react'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { LocationContext } from '../../../context/Location'
import { AppBar, CategoryTile, Chip, ChipRow, IconButton, SearchField, space } from '../../../ui/dastras'

// Menu params per service tile. Pharmacy and parcels may be empty for now.
const SERVICES = [
  { key: 'food', icon: 'bowl', label: 'dsCatFood', params: { selectedType: 'restaurant', queryType: 'restaurant', shopType: 'restaurant' } },
  { key: 'grocery', icon: 'basket', label: 'dsCatGrocery', params: { selectedType: 'grocery', queryType: 'grocery', shopType: 'grocery' } },
  { key: 'pharmacy', icon: 'pharmacy', label: 'dsCatPharmacy', params: { selectedType: 'pharmacy', queryType: 'restaurant', shopType: 'pharmacy' } },
  { key: 'parcel', icon: 'parcel', label: 'dsCatParcel', params: { selectedType: 'parcel', queryType: 'restaurant', shopType: 'parcel' } }
]

export const HOME_FILTERS = [
  { key: 'fast', icon: 'clock', label: 'dsChipFast' },
  { key: 'free', icon: 'scooter', label: 'dsChipFree' },
  { key: 'rating', icon: 'star', label: 'dsChipRating' },
  { key: 'deals', icon: 'tag', label: 'dsChipDeals' }
]

function HomeHeader({ onOpenAddress, activeFilters, onToggleFilter }) {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const insets = useSafeAreaInsets()
  const { location } = useContext(LocationContext)
  const address = location?.deliveryAddress === 'Current Location' ? t('currentLocation') : location?.deliveryAddress

  return (
    <View style={{ paddingTop: insets.top, gap: space[3] }}>
      <AppBar
        location
        title={address || t('selectLocation')}
        subtitle={t('dsDelivery')}
        onLocation={onOpenAddress}
        actions={<IconButton icon='chat' label={t('dsSupport')} onPress={() => navigation.navigate('Help')} />}
      />
      <View style={{ paddingHorizontal: space[4] }}>
        <Pressable accessibilityRole='search' onPress={() => navigation.navigate('Search')}>
          <View pointerEvents='none'>
            <SearchField editable={false} placeholder={t('dsSearchPlaceholder')} accessibilityLabel={t('search')} />
          </View>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: space[2], paddingHorizontal: space[4] }}>
        {SERVICES.map((s) => (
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
      <ChipRow>
        {HOME_FILTERS.map((f) => (
          <Chip key={f.key} icon={f.icon} label={t(f.label)} selected={!!activeFilters[f.key]} onPress={() => onToggleFilter(f.key)} />
        ))}
      </ChipRow>
    </View>
  )
}

export default React.memo(HomeHeader)
