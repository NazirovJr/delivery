import React from 'react'
import { StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { AppBar, IconButton, useDastras } from '../../../ui/dastras'

const CategoryPageHeader = ({ navigation, restaurantName, deliveryTime, onOpenSearch }) => {
  const { c } = useDastras()
  const { t } = useTranslation()

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.surface }]} edges={['top']}>
      <AppBar
        title={restaurantName}
        subtitle={t('dsDeliveryIn', { time: deliveryTime })}
        onBack={() => navigation.goBack()}
        backLabel={t('dsBack')}
        actions={<IconButton icon='search' label={t('dsSearch')} onPress={onOpenSearch} />}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { zIndex: 2 }
})

export default CategoryPageHeader
