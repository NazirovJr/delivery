import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Button, DText, Icon, space, useDastras } from '../../ui/dastras'

// Placeholder for a full-screen map when the Google Maps key is missing (see mapsAvailable()).
export default function MapFallback({ message, onBack, style }) {
  const { t } = useTranslation()
  const { c } = useDastras()
  return (
    <View style={[ds.noMap, style]}>
      <Icon name='pin' size={40} color={c.inkMuted} />
      <DText variant='body' color='inkMuted' style={{ textAlign: 'center' }}>{message}</DText>
      {onBack && <Button variant='primary' size='lg' label={t('dsBack')} onPress={onBack} />}
    </View>
  )
}

const ds = StyleSheet.create({
  noMap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3], padding: space[5], paddingBottom: space[8] }
})
