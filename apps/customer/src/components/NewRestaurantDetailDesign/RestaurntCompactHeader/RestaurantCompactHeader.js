import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { AppBar, IconButton, useDastras } from '../../../ui/dastras'

function RestaurantCompactHeader({ navigation, restaurantData, handleOpenSearch, handleNavigateToAbout }) {
  const { c } = useDastras()
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: c.surface, borderBottomColor: c.line }]}>
      <AppBar
        title={restaurantData?.restaurant?.name ?? ''}
        onBack={() => navigation.goBack()}
        backLabel={t('dsBack')}
        actions={
          <>
            <IconButton icon='search' label={t('dsSearch')} onPress={handleOpenSearch} />
            <IconButton icon='document' label={t('dsAbout')} onPress={handleNavigateToAbout} />
          </>
        }
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, borderBottomWidth: StyleSheet.hairlineWidth, justifyContent: 'center' }
})

export default RestaurantCompactHeader
